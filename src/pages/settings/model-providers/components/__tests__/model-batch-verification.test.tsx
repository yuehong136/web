import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { TenantModel } from '@/api/llm-provider-types'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'
import { ProviderModels } from '../provider-models'
import { checkVisibleModels } from '../use-model-verification'

const models = Array.from({ length: 7 }, (_, n): TenantModel => ({
  id: String(n + 1).repeat(32),
  name: 'shared name',
  provider_id: 'provider',
  provider_name: 'OpenAI',
  instance_id: 'connection-' + n,
  instance_name: n === 5 ? 'elsewhere' : 'target-' + n,
  model_types: n === 5 ? ['embedding'] : ['chat'],
  effective_status: n === 6 ? 'inactive' : 'active',
  status: 'active',
  is_tools: false,
  max_tokens: 500,
}))
const verified = {
  verified: true as const,
  model_type: 'chat' as const,
  model_name: 'shared name',
}
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
beforeEach(async () => {
  await changeLanguage('en-US')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('caps concurrent calls at three and does not schedule a new owner’s requests', async () => {
  let active = 0
  let peak = 0
  let current = true
  const update = vi.fn()
  const verify = vi
    .spyOn(modelProvidersAPI, 'verifyInstance')
    .mockImplementation(async (_provider, instance, model, signal) => {
      expect(signal?.aborted).toBe(false)
      expect(instance).toBe(
        model && models.find((item) => item.id === model.id)?.instance_id,
      )
      peak = Math.max(peak, ++active)
      await Promise.resolve()
      active--
      return verified
    })
  await checkVisibleModels(models, new AbortController(), () => current, update)
  expect(peak).toBe(3)
  expect(verify).toHaveBeenCalledTimes(models.length)
  verify.mockClear()
  update.mockClear()
  verify.mockImplementationOnce(async () => {
    await Promise.resolve()
    current = false
    return verified
  })
  await checkVisibleModels(models, new AbortController(), () => current, update)
  expect(verify).toHaveBeenCalledTimes(3)
  expect(update.mock.calls.every(([, status]) => status === 'checking')).toBe(
    true,
  )
})

it('stops queued checks on cancellation and lets session expiry terminate the run', async () => {
  const update = vi.fn()
  const verify = vi
    .spyOn(modelProvidersAPI, 'verifyInstance')
    .mockRejectedValue(new APIError(401, 'UNAUTHORIZED', 'expired'))
  const controller = new AbortController()
  await checkVisibleModels(models, controller, () => true, update)
  expect(controller.signal.aborted).toBe(true)
  expect(verify).toHaveBeenCalledTimes(3)
  await checkVisibleModels(models, controller, () => true, update)
  expect(verify).toHaveBeenCalledTimes(3)
  expect(update).not.toHaveBeenCalledWith(expect.anything(), 'fail')
})

it('checks only filtered active rows, shows per-row results, and retries only the failed ID', async () => {
  const native = stubNativeDialog()
  const client = new QueryClient()
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const verify = vi
    .spyOn(modelProvidersAPI, 'verifyInstance')
    .mockResolvedValue(verified)
    .mockRejectedValueOnce(new Error('private upstream diagnostic'))
  const run = async (title: string) => {
    const button = Array.from(container.querySelectorAll('button')).find(
      (element) => element.textContent === title,
    )
    expect(button).toBeDefined()
    await act(async () => button!.click())
    const dialog = document.querySelector('[role=alertdialog]')!
    expect(dialog.textContent).toContain('may charge')
    const confirm =
      dialog.querySelector<HTMLButtonElement>('button:last-child')!
    await act(async () => {
      confirm.click()
      confirm.click()
    })
    await flush()
    await flush()
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ProviderModels
            provider="OpenAI"
            models={models}
            defaults={[]}
            index={new Map()}
          />
        </QueryClientProvider>,
      ),
    )
    const search =
      container.querySelector<HTMLInputElement>('input[type=search]')!
    const filter = (value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(search, value)
        search.dispatchEvent(new Event('input', { bubbles: true }))
      })
    await filter('no matches')
    expect(container.textContent).not.toContain('Test models')
    await filter('target')
    await run('Test models (5)')
    expect(verify.mock.calls.map(([, connection]) => connection)).toEqual(
      models.slice(0, 5).map((model) => model.instance_id),
    )
    expect(container.textContent).toContain('4 passed · 1 failed')
    expect(container.textContent).not.toContain('private upstream')
    expect(
      container.querySelectorAll('[aria-label="Last test failed"]'),
    ).toHaveLength(1)
    await run('Retry failed (1)')
    expect(verify).toHaveBeenCalledTimes(6)
    expect(verify.mock.calls[5][2]?.id).toBe(models[0].id)
    expect(container.textContent).toContain('5 passed · 0 failed')
    await filter('')
    expect(container.textContent).not.toContain('5 passed')
    expect(container.textContent).toContain('Test models (6)')
    const embedding = Array.from(
      container.querySelectorAll('fieldset button'),
    ).find((button) => button.textContent?.includes('Embedding'))
    expect(embedding).toBeDefined()
    await act(async () => (embedding as HTMLButtonElement).click())
    await run('Test models (1)')
    expect(verify).toHaveBeenCalledTimes(7)
    expect(verify.mock.calls[6][2]?.id).toBe(models[5].id)
  } finally {
    await act(async () => root.unmount())
    native.restore()
    container.remove()
    client.clear()
  }
})
