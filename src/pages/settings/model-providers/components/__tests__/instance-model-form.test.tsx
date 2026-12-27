import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { TenantModel } from '@/api/llm-provider-types'
import {
  modelProviderKeys,
  useTenantModels,
} from '@/hooks/use-model-provider-request'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'
import { InstanceModelForm } from '../instance-model-form'

const row: TenantModel = {
  id: 'a'.repeat(32),
  tenant_id: 'team',
  provider_id: 'provider',
  provider_name: 'OpenAI',
  instance_id: 'instance-a',
  instance_name: 'Primary',
  name: 'same/name',
  model_types: ['chat'],
  status: 'active',
  effective_status: 'active',
  is_tools: true,
  max_tokens: 8192,
}
const confirmed: TenantModel = {
  ...row,
  model_types: ['embedding'],
  max_tokens: 0,
  is_tools: false,
}
const original = [
  { ...row, id: 'b'.repeat(32), instance_id: 'instance-b' },
  { ...row, extra: { verify: 'success' as const } },
]
const key = modelProviderKeys.models()
let native: ReturnType<typeof stubNativeDialog>
let root: Root
let host: HTMLDivElement
let client: QueryClient

function Workspace() {
  useTenantModels()
  return (
    <InstanceModelForm
      provider={row.provider_name}
      instance={row.instance_id}
      model={row}
      trigger={<button>Edit</button>}
    />
  )
}

beforeEach(async () => {
  native = stubNativeDialog()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await changeLanguage('en-US')
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  client.setQueryData(key, original)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Workspace />
      </QueryClientProvider>,
    ),
  )
  await act(async () => host.querySelector('button')!.click())
  const dialog = document.querySelector('dialog')!
  const tokens = dialog.querySelector<HTMLInputElement>('input[type=number]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(tokens, '0')
    tokens.dispatchEvent(new Event('input', { bubbles: true }))
  })
  for (const suffix of ['chat', 'embedding', 'tools']) {
    const field = dialog.querySelector<HTMLButtonElement>(
      '[id$="-' + suffix + '"]',
    )!
    await act(async () => field.click())
  }
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  native.restore()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const submit = () =>
  act(async () =>
    document.querySelector<HTMLButtonElement>('dialog [type=submit]')!.click(),
  )

it('shows the confirmed settings for exactly one instance before the inventory refetch resolves', async () => {
  const refresh = Promise.withResolvers<TenantModel[]>()
  const patch = Promise.withResolvers<TenantModel>()
  const inventory = vi
    .spyOn(modelProvidersAPI, 'models')
    .mockReturnValue(refresh.promise)
  const edit = vi
    .spyOn(modelProvidersAPI, 'editModel')
    .mockReturnValue(patch.promise)
  await submit()
  expect(edit).toHaveBeenCalledWith(
    row.provider_name,
    row.instance_id,
    row.id,
    {
      model_name: row.name,
      model_types: ['embedding'],
      max_tokens: 0,
      is_tools: false,
    },
  )
  expect(client.getQueryData(key)).toEqual(original)
  expect(inventory).not.toHaveBeenCalled()
  await act(async () => patch.resolve(confirmed))
  expect(inventory).toHaveBeenCalledOnce()
  expect(client.getQueryData(key)).toEqual([
    original[0],
    { ...confirmed, extra: { verify: 'success' } },
  ])
  const refreshed = [original[0]!, { ...confirmed, instance_name: 'Renamed' }]
  await act(async () => refresh.resolve(refreshed))
  expect(client.getQueryData(key)).toEqual(refreshed)
})

it.each(['account', 'tenant', 'instance', 'provider', 'removed'])(
  'does not patch a different or missing registration (%s)',
  async (which) => {
    const patch = Promise.withResolvers<TenantModel>()
    let current = true
    vi.spyOn(apiClient, 'captureOwner').mockReturnValue(() => current)
    vi.spyOn(modelProvidersAPI, 'editModel').mockReturnValue(patch.promise)
    const inventory = vi
      .spyOn(modelProvidersAPI, 'models')
      .mockReturnValue(new Promise(() => {}))
    await submit()
    if (which === 'account') current = false
    const rows = which === 'removed' ? [original[0]] : original
    client.setQueryData(key, rows)
    await act(async () =>
      patch.resolve({
        ...confirmed,
        ...(which === 'tenant' ? { tenant_id: 'other' } : {}),
        ...(which === 'instance' ? { instance_id: 'other' } : {}),
        ...(which === 'provider' ? { provider_name: 'other' } : {}),
      }),
    )
    expect(client.getQueryData(key)).toEqual(rows)
    expect(inventory).toHaveBeenCalledTimes(current ? 1 : 0)
  },
)
