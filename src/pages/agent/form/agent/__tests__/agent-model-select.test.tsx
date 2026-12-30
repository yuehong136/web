import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useForm, useWatch } from 'react-hook-form'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { projectTenantModels } from '@/api/llm'
import type { TenantModel } from '@/api/llm-provider-types'
import { Form } from '@/components/ui/form'
import { ModelOwner } from '@/hooks/model-owner'
import { llmKeys } from '@/hooks/use-llm-request'
import { setProductLanguage } from '@/locales/i18n'
import { hasSelectedModelCapability } from '@/stores/model'
import { LLMSelectField } from '../../components/llm-select-field'

const row = (
  n: number,
  types: TenantModel['model_types'],
  active = true,
): TenantModel => ({
  id: n.toString(16).padStart(32, 'a'),
  name: 'shared',
  provider_id: 'p',
  provider_name: 'Fixture',
  instance_id: 'i' + n,
  instance_name: 'instance-' + n,
  model_types: types,
  status: 'active',
  effective_status: active ? 'active' : 'inactive',
  is_tools: true,
  max_tokens: 4096,
})

function AgentModel({ value }: { value: string }) {
  const form = useForm({ defaultValues: { llm_id: value } })
  const selected = useWatch({ control: form.control, name: 'llm_id' })
  return (
    <Form {...form}>
      <LLMSelectField type="chat" valueMode="nameWithProvider" />
      <button
        type="button"
        data-focus-model
        onClick={() => form.setFocus('llm_id')}
      >
        Focus field
      </button>
      <output>{selected}</output>
    </Form>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('offers only the owner’s enabled chat models and keeps an unavailable saved reference until explicit selection', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  await setProductLanguage('en-US')
  const client = new QueryClient()
  const ours = [
    row(1, ['chat']),
    row(2, ['chat', 'image2text']),
    row(3, ['tts']),
    row(4, ['speech2text']),
    row(5, ['image2text']),
    row(6, ['embedding']),
    row(7, ['chat'], false),
  ]
  const options = projectTenantModels(ours)
  client.setQueryData(llmKeys.myLLMs('asset-owner'), options)
  client.setQueryData(llmKeys.myLLMs(), projectTenantModels([row(8, ['chat'])]))
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ModelOwner.Provider value="asset-owner">
            <AgentModel value={ours[6].id} />
          </ModelOwner.Provider>
        </QueryClientProvider>,
      ),
    )
    expect(container.querySelector('output')?.textContent).toBe(ours[6].id)
    const trigger = container.querySelector<HTMLButtonElement>(
      '[aria-haspopup="dialog"]',
    )!
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-focus-model]')!.click(),
    )
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger))
    await act(async () => trigger.click())
    const selectable = [
      ...document.querySelectorAll<HTMLElement>('[role="option"]'),
    ].filter((item) => item.getAttribute('aria-disabled') !== 'true')
    expect(selectable.map((item) => item.dataset.value).sort()).toEqual([
      ours[0].id,
      ours[1].id,
    ])
    const visual = selectable.find((item) => item.dataset.value === ours[1].id)!
    expect(visual.textContent).toContain('instance-2')
    await act(async () => visual.click())
    expect(container.querySelector('output')?.textContent).toBe(ours[1].id)
    expect(hasSelectedModelCapability(options, ours[1].id, 'image2text')).toBe(
      true,
    )
    expect(hasSelectedModelCapability(options, ours[0].id, 'image2text')).toBe(
      false,
    )
  } finally {
    await act(async () => root.unmount())
    container.remove()
    client.clear()
  }
})
