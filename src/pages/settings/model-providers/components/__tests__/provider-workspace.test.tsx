import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ProviderDetail } from '../provider-detail'
import { ProviderList } from '../provider-list'
import { gatewayIndex, type GatewayIndex } from '../provider-health'
import {
  modelProviderKeys,
  useModelProviders,
  useTenantModels,
} from '@/hooks/use-model-provider-request'
import { modelGatewayKeys } from '@/hooks/use-model-gateway-request'
import i18n from '@/locales/i18n'
import { APIError } from '@/api/client'
import { modelDeletionReferences } from '@/api/llm-reference-error'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import type { ModelDefault } from '@/api/llm-provider-types'
import type { GatewayCatalog } from '@/api/model-gateway'

const mocks = vi.hoisted(() => ({
  providers: vi.fn(),
  instances: vi.fn(),
  models: vi.fn(),
  catalog: vi.fn(),
  instanceCatalog: vi.fn(),
  importModels: vi.fn(),
  addModel: vi.fn(),
  editModel: vi.fn(),
  updateInstance: vi.fn(),
  verifyInstance: vi.fn(),
  instanceTasks: vi.fn(),
  instanceBalance: vi.fn(),
  deleteProvider: vi.fn(),
  deleteInstance: vi.fn(),
  deleteModel: vi.fn(),
  setModelStatus: vi.fn(),
}))
vi.mock('@/api/llm-providers', () => ({ modelProvidersAPI: mocks }))
let root: Root, container: HTMLDivElement, client: QueryClient
let native: ReturnType<typeof stubNativeDialog>
let index: GatewayIndex, defaults: ModelDefault[]
const add = vi.fn()
const removed = vi.fn()
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const MODEL_ID = 'a'.repeat(32)
const instance = (name = 'default', provider = 'OpenAI') => ({
  id: 'instance-a',
  provider_id: 'provider-a',
  provider_name: provider,
  instance_name: name,
  has_api_key: true,
  base_url: name === 'default' ? '' : 'https://fixture.invalid',
  region: '',
  status: 'active',
})
const model = {
  id: MODEL_ID,
  provider_name: 'OpenAI',
  instance_id: 'instance-a',
  instance_name: 'default',
  name: 'Referenced model',
  model_types: ['chat'],
  status: 'active',
  effective_status: 'active',
  max_tokens: 0,
  is_tools: false,
}

/** The list and the detail as the page composes them, for one provider. */
function Workspace({ created }: { created?: string }) {
  const [editing, setEditing] = useState<string | null>(created ?? null)
  const providers = useModelProviders()
  const models = useTenantModels()
  const name = providers.data?.[0]?.name
  if (!providers.data || !name) return null
  return (
    <>
      <ProviderList
        providers={providers.data}
        models={models.data}
        defaults={defaults}
        index={index}
        selection={{ kind: 'provider', name }}
        onSelect={vi.fn()}
        onConnect={add}
      />
      <ProviderDetail
        editing={editing}
        onEditingChange={setEditing}
        name={name}
        gatewayDefault={true}
        models={models.data}
        modelsFailed={models.isError}
        defaults={defaults}
        index={index}
        onAddConnection={add}
        onRemoved={removed}
      />
    </>
  )
}
const render = (created?: string) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Workspace created={created} />
      </QueryClientProvider>,
    ),
  )
const list = () => container.querySelector('[data-slot="provider-list"]')
const detail = () => container.querySelector('[data-slot="provider-detail"]')
const confirm = async () => {
  const dialog = document.querySelector('[role="alertdialog"]')!
  await act(async () =>
    (dialog.querySelector('button:last-child') as HTMLButtonElement).click(),
  )
  await flush()
  await flush()
  return dialog
}
beforeEach(async () => {
  native = stubNativeDialog()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // The form measures the checkbox in the connection form.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.resetAllMocks()
  await i18n.changeLanguage('en-US')
  index = new Map()
  defaults = []
  mocks.providers.mockResolvedValue([{ name: 'OpenAI' }])
  mocks.models.mockResolvedValue([])
  mocks.instanceCatalog.mockResolvedValue({
    version: 'default',
    supports_remote: false,
    remote: false,
    items: [],
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  native.restore()
  container.remove()
  vi.unstubAllGlobals()
})

it('keeps the newly saved connection open by ID across a refreshed order and respects a manual close', async () => {
  const rows = [instance('same'), { ...instance('same'), id: 'saved' }]
  mocks.instances
    .mockResolvedValueOnce(rows)
    .mockResolvedValue([...rows].reverse())
  await render('saved')
  const editor = () => detail()?.querySelector('form [id^="name-"]')
  await vi.waitFor(() => expect(editor()?.id).toBe('name-saved'))
  const refresh = () =>
    act(async () => {
      await client.invalidateQueries({ queryKey: modelProviderKeys.all })
    })
  await refresh()
  await flush()
  expect(editor()?.id).toBe('name-saved')
  await act(async () =>
    detail()
      ?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
      ?.click(),
  )
  expect(editor()).toBeNull()
  await refresh()
  await flush()
  expect(editor()).toBeNull()
})

it('hides a provider from the list only after the instances query confirms an empty list', async () => {
  let resolve!: (instances: unknown[]) => void
  mocks.instances.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done
    }),
  )
  await render()
  await flush()
  expect(mocks.instances).toHaveBeenCalledWith(
    'OpenAI',
    expect.any(AbortSignal),
  )
  expect(list()?.textContent).toContain('OpenAI')
  expect(detail()?.textContent).toContain('Loading')
  expect(list()?.textContent).toContain('0 of 7 set')
  await act(async () => resolve([]))
  await flush()
  expect(list()?.querySelector('button[aria-current]')).toBeNull()
  expect(add).not.toHaveBeenCalled()
})

it('keeps a failed instances query visible and retries to a populated provider', async () => {
  mocks.instances.mockRejectedValueOnce(new Error('private provider detail'))
  mocks.instances.mockResolvedValueOnce([instance('Primary connection')])
  await render()
  await flush()
  await flush()
  expect(detail()?.textContent).toContain('OpenAI')
  expect(container.textContent).not.toContain('private provider detail')
  const retry = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'Retry',
  )!
  expect(retry).toBeDefined()
  await act(async () => retry.click())
  await flush()
  expect(container.textContent).toContain('Primary connection')
  expect(mocks.instances).toHaveBeenCalledTimes(2)
})

it('shows a refetch error even when a previous successful instances list was empty', async () => {
  mocks.instances.mockResolvedValueOnce([])
  await render()
  await flush()
  await flush()
  expect(detail()?.querySelector('[data-slot="connection-row"]')).toBeNull()
  mocks.instances.mockRejectedValueOnce(new Error('private failure'))
  await act(async () =>
    client.refetchQueries({ queryKey: modelProviderKeys.instances('OpenAI') }),
  )
  await flush()
  expect(detail()?.textContent).toContain('Retry')
})

it.each(['en-US', 'zh-CN'])(
  'lists typed deletion references inside the open confirmation in %s',
  async (language) => {
    await i18n.changeLanguage(language)
    mocks.providers.mockResolvedValue([{ name: 'ZHIPU-AI' }])
    mocks.instances.mockResolvedValue([instance('default', 'ZHIPU-AI')])
    mocks.deleteProvider.mockRejectedValue(
      new APIError(409, 'MODEL_REFERENCED', 'private server message', {
        references: [
          {
            resource_type: 'Knowledgebase',
            resource_id: 'dataset-a',
            resource_name: 'stream_citation_e2e',
            model_names: ['glm-5-turbo'],
            is_deleted: false,
          },
          {
            resource_type: 'Dialog',
            resource_id: 'chat-a',
            resource_name: 'Old chat',
            model_names: ['glm-4-airx'],
            is_deleted: true,
          },
          {
            resource_type: 'UserCanvasVersion',
            resource_id: 'version-a',
            resource_name: '<img src=x onerror=alert(1)>',
            model_names: ['glm-5-turbo'],
            is_deleted: false,
          },
          ...['ImageBatch', 'VideoJob'].map((resource_type) => ({
            resource_type,
            resource_id: null,
            resource_name: null,
            model_names: ['media-model'],
            is_deleted: false,
          })),
        ],
      }),
    )
    await render()
    await flush()
    await flush()
    const providerDelete = [
      ...detail()!.querySelectorAll<HTMLButtonElement>('header button'),
    ].at(-1)!
    await act(async () => providerDelete.click())
    const dialog = await confirm()
    expect(mocks.deleteProvider).toHaveBeenCalledWith('ZHIPU-AI')
    expect(removed).not.toHaveBeenCalled()
    const alert = dialog.querySelector('[role="alert"]')!
    expect(alert.querySelectorAll('li')).toHaveLength(5)
    expect(alert.textContent).toContain(
      language === 'zh-CN' ? '进行中的图片任务' : 'Active image jobs',
    )
    expect(alert.textContent).toContain(
      language === 'zh-CN' ? '进行中的视频任务' : 'Active video jobs',
    )
    expect(alert.textContent).toContain('stream_citation_e2e')
    expect(alert.textContent).toContain('glm-5-turbo')
    expect(alert.textContent).toContain('glm-4-airx')
    expect(alert.textContent).toContain(
      language === 'zh-CN' ? '已删除的配置' : 'deleted configuration',
    )
    expect(alert.textContent).toContain(
      language === 'zh-CN' ? '当前发布版本' : 'current published version',
    )
    expect(alert.textContent).not.toContain('private server message')
    expect(alert.querySelector('img')).toBeNull()
    expect(dialog.isConnected).toBe(true)
  },
)

it('rejects malformed or unrelated error details instead of rendering arbitrary server data', () => {
  expect(
    modelDeletionReferences(
      new APIError(409, 'MODEL_REFERENCED', 'private', {
        references: [{ secret: 'hidden' }],
      }),
    ),
  ).toBeNull()
  expect(
    modelDeletionReferences(
      new APIError(500, 'MODEL_REFERENCED', 'private', { references: [] }),
    ),
  ).toBeNull()
  expect(modelDeletionReferences(new Error('private'))).toBeNull()
})

it.each(['instance', 'model'])(
  'keeps %s deletion references visible in its own confirmation',
  async (scope) => {
    mocks.instances.mockResolvedValue([instance()])
    mocks.models.mockResolvedValue([model])
    const operation =
      scope === 'instance' ? mocks.deleteInstance : mocks.deleteModel
    operation.mockRejectedValue(
      new APIError(409, 'MODEL_REFERENCED', 'private', {
        references: [
          {
            resource_type: 'UserCanvasVersion',
            resource_id: 'version-a',
            resource_name: 'Historical agent',
            model_names: ['Referenced model'],
            is_deleted: false,
          },
        ],
      }),
    )
    await render()
    await flush()
    await flush()
    if (scope === 'instance') {
      const button = [
        ...container.querySelectorAll('[data-slot="connection-row"] button'),
      ].find((button) => button.textContent === 'Delete') as HTMLButtonElement
      await act(async () => button.click())
    } else {
      await vi.waitFor(() =>
        expect(
          container.querySelector('[data-slot="provider-models"] tbody tr'),
        ).not.toBeNull(),
      )
      const actions = [
        ...container.querySelectorAll(
          '[data-slot="provider-models"] tbody button',
        ),
      ].at(-1) as HTMLButtonElement
      await act(async () => actions.click())
      const remove = [
        ...document.querySelectorAll('[role="dialog"] button'),
      ].find((button) => button.textContent === 'Delete') as HTMLButtonElement
      await act(async () => remove.click())
    }
    const dialog = await confirm()
    expect(operation).toHaveBeenCalledWith(
      'OpenAI',
      'instance-a',
      ...(scope === 'model' ? ['Referenced model'] : []),
    )
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'Historical agent',
    )
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'Referenced model',
    )
    expect(dialog.isConnected).toBe(true)
  },
)

it('tests the saved connection and retries a rejected rename without a credential', async () => {
  mocks.instances.mockResolvedValue([instance('primary')])
  mocks.models.mockResolvedValue([{ ...model, instance_name: 'primary' }])
  mocks.verifyInstance
    .mockRejectedValueOnce(new Error('private'))
    .mockRejectedValueOnce(new APIError(408, 'TIMEOUT', 'private'))
    .mockResolvedValue({ model_name: model.name })
  mocks.updateInstance
    .mockRejectedValueOnce(new APIError(409, '409', 'private'))
    .mockResolvedValue({})
  await render()
  await flush()
  await flush()
  const row = () => container.querySelector('[data-slot="connection-row"]')!
  const click = async (text: string) => {
    const button = [...row().querySelectorAll('button')].find(
      (b) => b.textContent === text,
    )!
    await act(async () => button.click())
    await flush()
  }
  const initialReads = mocks.models.mock.calls.length
  await click('Test connection')
  expect(mocks.models.mock.calls.length).toBeGreaterThan(initialReads)
  expect(row().querySelector('[role="alert"]')?.textContent).toContain(
    'Connection test failed',
  )
  expect(row().textContent).not.toContain('private')
  await click('Test connection')
  expect(row().textContent).toContain('The connection test timed out')
  expect(row().textContent).not.toContain('private')
  await click('Test connection')
  expect(mocks.verifyInstance).toHaveBeenCalledWith('OpenAI', 'instance-a')
  expect(row().querySelector('output')?.textContent).toContain(model.name)
  await click('Edit')
  const input = row().querySelector<HTMLInputElement>('#name-instance-a')!
  const change = (name: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, name)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  await change('a/b')
  await click('Save')
  expect(mocks.updateInstance).not.toHaveBeenCalled()
  await change('taken')
  await click('Save')
  expect(input.value).toBe('taken')
  expect(document.activeElement).toBe(input)
  expect(row().textContent).toContain('already has an instance')
  expect(row().textContent).not.toContain('private')
  const credential = row().querySelector<HTMLInputElement>('#key-instance-a')!
  expect(credential.type).toBe('password')
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(credential, '   ')
    credential.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await change('backup')
  await click('Save')
  expect(mocks.updateInstance).toHaveBeenLastCalledWith(
    'OpenAI',
    'instance-a',
    { instance_name: 'backup' },
  )
  expect(row().querySelector('form')).toBeNull()
})

it('edits registered settings, keeps a rejected draft, and refreshes inventory and defaults', async () => {
  mocks.instances.mockResolvedValue([
    {
      id: 'instance-a',
      provider_name: 'OpenAI',
      instance_name: 'Primary connection',
      status: 'active',
    },
  ])
  const model = {
    id: 'a'.repeat(32),
    instance_id: 'instance-a',
    instance_name: 'Primary connection',
    provider_name: 'OpenAI',
    name: 'Registered/model',
    model_types: ['chat'],
    max_tokens: 8192,
    status: 'active',
    is_tools: true,
  }
  mocks.models.mockResolvedValue([model])
  mocks.editModel
    .mockRejectedValueOnce(
      new APIError(409, 'CONFLICT', 'private server detail'),
    )
    .mockImplementationOnce(async () => {
      const saved = { ...model, model_types: ['embedding'], max_tokens: 0 }
      mocks.models.mockResolvedValue([saved])
      return saved
    })
  await render()
  const trigger = await vi.waitFor(async () => {
    await flush()
    const button = container.querySelector<HTMLButtonElement>(
      '[aria-label="Edit model"]',
    )
    expect(button).not.toBeNull()
    return button!
  })
  await act(async () => trigger.click())
  const dialog = document.querySelector('dialog[open]')!
  expect(
    [...dialog.querySelectorAll('input:disabled')].map(
      (field) => (field as HTMLInputElement).value,
    ),
  ).toEqual(['Registered/model'])
  const maxTokens =
    dialog.querySelector<HTMLInputElement>('input[type=number]')!
  expect(maxTokens.value).toBe('8192')
  expect(
    dialog.querySelector('[id$="-tools"]')?.getAttribute('aria-checked'),
  ).toBe('true')
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(maxTokens, '0')
    maxTokens.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const types = [...dialog.querySelectorAll<HTMLLabelElement>('fieldset label')]
  const toggle = (name: string) =>
    types
      .find((label) => label.textContent === name)!
      .querySelector<HTMLButtonElement>('[role="checkbox"]')!
  const submit = () =>
    dialog.querySelector<HTMLButtonElement>('[type="submit"]')!.click()
  expect(toggle('Chat').getAttribute('aria-checked')).toBe('true')
  await act(async () => toggle('Chat').click())
  await act(async () => submit())
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
    'Select at least one model type.',
  )
  expect(mocks.editModel).not.toHaveBeenCalled()

  await act(async () => toggle('Embedding').click())
  await act(async () => submit())
  await flush()
  await flush()
  expect(dialog.isConnected).toBe(true)
  expect(toggle('Embedding').getAttribute('aria-checked')).toBe('true')
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
    'Your entries are kept.',
  )

  client.setQueryData(modelProviderKeys.defaults(), [])
  await act(async () => submit())
  await flush()
  await flush()
  expect(mocks.editModel).toHaveBeenLastCalledWith(
    'OpenAI',
    'instance-a',
    model.id,
    {
      model_name: model.name,
      model_types: ['embedding'],
      max_tokens: 0,
      is_tools: true,
    },
  )
  expect(
    client.getQueryState(modelProviderKeys.defaults())?.isInvalidated,
  ).toBe(true)
  expect(
    container.querySelector(
      '[data-slot="provider-models"] tbody [data-slot="model-capabilities"]',
    )?.textContent,
  ).toContain('Embedding')
  expect(dialog.isConnected).toBe(false)
})

it('joins gateway health, price and calls to the model row and raises the failing connection', async () => {
  mocks.instances.mockResolvedValue([instance('Primary connection')])
  mocks.models.mockResolvedValue([
    { ...model, instance_name: 'Primary connection', max_tokens: 8192 },
  ])
  index = gatewayIndex({
    models: [
      {
        model_id: MODEL_ID,
        state: 'closed',
        max_input_tokens: 1_000_000,
        requests_7d: 37,
        pricing: {
          input_cost_per_token: 0.000002,
          output_cost_per_token: 0.000008,
        },
        health: {
          status: 'unhealthy',
          failure_class: 'credential',
          status_code: 401,
          error_message: 'private upstream body',
          response_time_ms: 0,
          checked_at: null,
        },
      },
    ],
  } as unknown as GatewayCatalog)
  await render()
  await flush()
  await flush()
  const row = container.querySelector('[data-slot="provider-models"] tbody tr')!
  expect(row.textContent).toContain('$2.00 / $8.00')
  expect(row.textContent).toContain('1M')
  expect(row.textContent).toContain('37 calls in 7 days')
  const alert = detail()!.querySelector('[role="alert"]')!
  expect(alert.textContent).toContain('Primary connection')
  expect(container.textContent).not.toContain('private upstream body')
  // The list carries the same verdict as text, not colour alone.
  expect(list()?.textContent).toContain('Some models are unavailable')
  // "Edit connection" opens that connection's form in place.
  const edit = [...alert.querySelectorAll('button')].at(-1)!
  await act(async () => edit.click())
  expect(
    container.querySelector('[data-slot="connection-row"] form'),
  ).not.toBeNull()
})

it('asks before turning off a model that is a default and names the use', async () => {
  mocks.instances.mockResolvedValue([instance()])
  mocks.models.mockResolvedValue([model])
  mocks.setModelStatus.mockResolvedValue(true)
  defaults = [
    {
      model_type: 'chat',
      model_id: MODEL_ID,
      model_provider: 'OpenAI',
      model_instance: 'default',
      model_name: 'Referenced model',
      enable: true,
    },
  ]
  await render()
  await flush()
  await flush()
  const toggle = container.querySelector<HTMLButtonElement>(
    '[data-slot="provider-models"] tbody [role="switch"]',
  )!
  await act(async () => toggle.click())
  expect(mocks.setModelStatus).not.toHaveBeenCalled()
  const dialog = document.querySelector('[role="alertdialog"]')!
  expect(dialog.textContent).toContain('Referenced model')
  await confirm()
  expect(mocks.setModelStatus).toHaveBeenCalledExactlyOnceWith(
    'OpenAI',
    'instance-a',
    'Referenced model',
    MODEL_ID,
    false,
  )
})

it('requests provider tasks only on expansion and retries safely with the stable instance ID', async () => {
  mocks.providers.mockResolvedValue([{ name: 'GiteeAI' }])
  mocks.instances.mockResolvedValue([instance('Primary', 'GiteeAI')])
  mocks.instanceTasks
    .mockRejectedValueOnce(new APIError(502, '502', 'private failure'))
    .mockResolvedValueOnce([{ task_id: 'job-1', status: 'failed' }])
    .mockResolvedValueOnce([])
  await render()
  await flush()
  await flush()
  expect(mocks.instanceTasks).not.toHaveBeenCalled()
  const click = async (label: string) => {
    const target = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[data-slot="connection-row"] button',
      ),
    ].find((el) => el.textContent === label)!
    await act(async () => target.click())
    await flush()
  }
  await click('Provider tasks')
  expect(mocks.instanceTasks).toHaveBeenCalledWith(
    'GiteeAI',
    'instance-a',
    expect.any(AbortSignal),
  )
  expect(container.textContent).not.toContain('private failure')
  expect(container.textContent).toContain('Could not load provider tasks')
  await click('Retry')
  expect(container.textContent).toContain('job-1')
  expect(container.textContent).toContain('Failed')
  await click('Refresh')
  expect(container.textContent).not.toContain('job-1')
  expect(container.textContent).toContain('No provider tasks yet')
})

it('checks balances only on supported active connections, clears stale results on failure and shows provider units', async () => {
  const supported = { ...instance(), supports_balance: true }
  mocks.instances.mockResolvedValue([
    supported,
    { ...instance('Legacy'), id: 'instance-b' },
    {
      ...supported,
      id: 'instance-c',
      instance_name: 'Paused',
      status: 'inactive',
    },
  ])
  mocks.instanceBalance
    .mockResolvedValueOnce({
      balance: 0,
      currency: 'CNY',
      is_available: false,
      balance_infos: [
        {
          currency: 'CNY',
          total_balance: 0,
          granted_balance: 0,
          topped_up_balance: 0,
        },
        { currency: 'USD', total_balance: -0.012 },
      ],
    })
    .mockRejectedValueOnce(new APIError(502, '502', 'private failure'))
    .mockResolvedValueOnce({
      total_quota: 2500,
      total_used_quota: 0,
      request_count: 0,
    })
    .mockResolvedValueOnce({ credit: 12.5 })
  await render()
  await flush()
  await flush()
  expect(mocks.instanceBalance).not.toHaveBeenCalled()
  const click = async (label: string) => {
    const controls = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[data-slot="connection-row"] button',
      ),
    ].filter((button) => button.textContent === label)
    expect(controls).toHaveLength(1)
    await act(async () => controls[0]!.click())
    await flush()
  }
  await click('Provider balance')
  expect(mocks.instanceBalance).toHaveBeenCalledExactlyOnceWith(
    'OpenAI',
    'instance-a',
    expect.any(AbortSignal),
  )
  expect(container.textContent).toContain('0 CNY')
  expect(container.textContent).toContain('Promotional credit0 CNY')
  expect(container.textContent).toContain('Paid balance0 CNY')
  expect(container.textContent).toContain('-0.012 USD')
  expect(container.textContent).toContain('Insufficient funds')
  await act(async () =>
    client.invalidateQueries({ queryKey: modelProviderKeys.all }),
  )
  await flush()
  expect(mocks.instanceBalance).toHaveBeenCalledTimes(1)
  await click('Refresh')
  expect(container.textContent).not.toContain('private failure')
  expect(container.textContent).not.toContain('CNY')
  expect(container.textContent).toContain('Could not retrieve the balance')
  await click('Retry')
  expect(container.textContent).toContain('Total quota2,500')
  expect(container.textContent).toContain('Used quota0')
  expect(container.textContent).toContain('Requests0')
  await click('Refresh')
  expect(container.textContent).toContain('Credits12.5')
  expect(container.textContent).not.toContain('USD')
  await click('Provider balance')
  expect(container.textContent).not.toContain('Credits12.5')
})

const clickCatalog = async (text: string) => {
  const button = await vi.waitFor(async () => {
    await flush()
    const found = [
      ...document.querySelectorAll<HTMLButtonElement>('button'),
    ].find((el) => el.textContent?.startsWith(text))
    expect(found?.disabled).toBe(false)
    return found!
  })
  await act(async () => button.click())
  await flush()
}
const presets = ['Existing', 'Example A', 'Example B', 'Other'].map((name) => ({
  ...model,
  name,
  model_name: name,
  display_name: name,
  source: 'static',
  features: [],
}))
const snapshot = {
  version: 'a'.repeat(64),
  remote: false,
  supports_remote: true,
  items: presets,
}
const selectCatalogModel = async (name: string) => {
  const checkbox = document.querySelector<HTMLButtonElement>(
    `dialog [role="checkbox"][aria-label="${name}"]`,
  )!
  await act(async () => checkbox.click())
  await flush()
}

it('compares per connection, preserves filters on cancel, retries atomic additions and confirms removal separately', async () => {
  mocks.instances.mockResolvedValue([instance()])
  mocks.instanceCatalog.mockResolvedValue(snapshot)
  mocks.models.mockResolvedValue([
    presets[0],
    { ...presets[2], instance_id: 'other' },
  ])
  mocks.importModels
    .mockRejectedValueOnce(new Error('private-endpoint'))
    .mockResolvedValueOnce({ added: [presets[1], presets[2]], skipped: [] })
  await render()
  await clickCatalog('Manage models')
  expect(document.body.textContent).toContain('3 available')
  expect(
    mocks.instanceCatalog.mock.calls.every((call) => call[2] === false),
  ).toBe(true)
  const search = document.querySelector<HTMLInputElement>(
    'dialog input[type="search"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search, 'Example')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const selectAll = document.querySelector<HTMLButtonElement>(
    'dialog label [role="checkbox"]',
  )!
  expect(selectAll.parentElement?.textContent).toContain(
    'Select all matching (2)',
  )
  await act(async () => selectAll.click())
  await selectCatalogModel('Example B')
  await clickCatalog('Add selected (1)')
  expect(mocks.importModels).not.toHaveBeenCalled()
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
    'gateway enables new models',
  )
  const cancel = document.querySelector<HTMLButtonElement>(
    '[role="alertdialog"] button',
  )!
  await act(async () => {
    cancel.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await flush()
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  expect(document.querySelector('dialog input[type="search"]')).toBe(search)
  expect(search.value).toBe('Example')
  await selectCatalogModel('Example B')
  await clickCatalog('Add selected (2)')
  await confirm()
  expect(document.body.textContent).not.toContain('private-endpoint')
  expect(
    document.querySelector('[role="alertdialog"] [role="alert"]'),
  ).not.toBeNull()
  expect(mocks.importModels).toHaveBeenCalledTimes(1)
  const catalog = modelGatewayKeys.catalog()
  const overview = modelGatewayKeys.overview(7)
  client.setQueryData(catalog, { models: [] })
  client.setQueryData(overview, { count: 0 })
  mocks.models.mockResolvedValue([presets[0], presets[1], presets[2]])
  await confirm()
  expect(mocks.importModels.mock.calls).toEqual(
    Array(2).fill([
      'OpenAI',
      'instance-a',
      {
        version: snapshot.version,
        remote: false,
        models: ['Example A', 'Example B'].map((model_name) => ({
          model_name,
          model_types: ['chat'],
          max_tokens: 0,
          is_tools: false,
        })),
      },
    ]),
  )
  expect(mocks.addModel).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('Added 2.')
  expect(client.getQueryState(catalog)?.isInvalidated).toBe(true)
  expect(client.getQueryState(overview)?.isInvalidated).toBe(true)
  await clickCatalog('Registered')
  await clickCatalog('Remove matching models (3)')
  expect(mocks.deleteModel).not.toHaveBeenCalled()
  await confirm()
  expect(mocks.deleteModel).toHaveBeenCalledWith('OpenAI', 'instance-a', [
    'Existing',
    'Example A',
    'Example B',
  ])
})

it('fetches live inventory only on demand, exposes differences and refuses to submit a stale preview', async () => {
  mocks.instances.mockResolvedValue([instance()])
  mocks.models.mockResolvedValue([
    { ...presets[0], max_tokens: 8192, status: 'inactive' },
    { ...model, name: 'custom' },
  ])
  const live = {
    ...snapshot,
    remote: true,
    version: 'b'.repeat(64),
    items: [
      ...presets,
      {
        ...presets[0],
        model_name: 'Live',
        display_name: 'Live',
        source: 'remote',
      },
    ],
  }
  let fail = true
  mocks.instanceCatalog.mockImplementation(async (_provider, _id, remote) => {
    if (!remote) return snapshot
    if (fail) throw new Error('private key')
    return live
  })
  mocks.importModels.mockRejectedValue(
    new APIError(409, 'CONFLICT', 'private server message'),
  )
  await render()
  await vi.waitFor(async () => {
    await flush()
    expect(container.textContent).toContain('3 available')
  })
  expect(mocks.instanceCatalog.mock.calls.some((call) => call[2])).toBe(false)
  await clickCatalog('Refresh models')
  expect(document.body.textContent).toContain(
    'Could not fetch the complete provider list',
  )
  expect(document.body.textContent).not.toContain('private key')
  expect(document.querySelector('dialog [role="checkbox"]')).toBeNull()
  fail = false
  await clickCatalog('Retry')
  await clickCatalog('Differences')
  expect(document.querySelector('dialog')?.textContent).toContain('8,192')
  expect(document.querySelector('dialog')?.textContent).toContain('Context —')
  await clickCatalog('Outside catalog')
  expect(document.querySelector('dialog')?.textContent).toContain('custom')
  expect(mocks.deleteModel).not.toHaveBeenCalled()
  await clickCatalog('Available')
  await selectCatalogModel('Live')
  await clickCatalog('Add selected (1)')
  await confirm()
  expect(mocks.importModels).toHaveBeenCalledWith('OpenAI', 'instance-a', {
    version: live.version,
    remote: true,
    models: [
      {
        model_name: 'Live',
        model_types: ['chat'],
        max_tokens: 0,
        is_tools: false,
      },
    ],
  })
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
    'catalog changed',
  )
  expect(
    mocks.instanceCatalog.mock.calls.filter((call) => call[2]),
  ).toHaveLength(2)
  expect(mocks.editModel).not.toHaveBeenCalled()
})

it.each([
  [
    'Ollama',
    'https://ollama.com',
    'https://github.com/infiniflow/ragflow/blob/main/docs/guides/models/deploy_local_llm.mdx',
  ],
  ['MinerU', 'https://mineru.net', 'https://github.com/opendatalab/MinerU'],
  ['FunASR', 'https://github.com/modelscope/FunASR', null],
  ['Unknown', null, null],
])(
  'keeps the %s website and setup guide distinct from the saved endpoint',
  async (name, website, guide) => {
    mocks.providers.mockResolvedValue([{ name }])
    mocks.instances.mockResolvedValue([instance('saved', name!)])
    await render()
    await vi.waitFor(() => expect(detail()?.textContent).toContain('saved'))
    const links = [...detail()!.querySelectorAll<HTMLAnchorElement>('header a')]
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      [website, guide].filter(Boolean),
    )
    expect(
      links.every(
        (link) =>
          link.target === '_blank' &&
          link.relList.contains('noopener') &&
          link.relList.contains('noreferrer'),
      ),
    ).toBe(true)
  },
)

it('requires a fresh StepFun key after moving a saved connection', async () => {
  mocks.providers.mockResolvedValue([{ name: 'StepFun' }])
  mocks.instances.mockResolvedValue([
    { ...instance('primary', 'StepFun'), region: 'plan' },
  ])
  mocks.updateInstance.mockResolvedValue({})
  await render('instance-a')
  await vi.waitFor(() =>
    expect(container.querySelector('#url-instance-a')).toBeTruthy(),
  )
  const set = async (prefix: string, value: string) =>
    act(async () => {
      const input = container.querySelector<HTMLInputElement>(
        `#${prefix}-instance-a`,
      )!
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const save = () =>
    [...container.querySelectorAll('form button')].find(
      (button) => button.textContent === 'Save',
    ) as HTMLButtonElement
  expect(
    container.querySelector('#region-instance-a')?.getAttribute('role'),
  ).toBe('combobox')
  expect(container.textContent).toContain('Step Plan')
  await set('url', 'https://api.stepfun.com/v1')
  await set('key', 'before')
  expect(save().disabled).toBe(true)
  expect(container.querySelector('[role=alert]')).toBeTruthy()
  await set('url', 'https://private.invalid/step')
  expect(
    container.querySelector<HTMLInputElement>('#key-instance-a')?.value,
  ).toBe('')
  expect(
    container.querySelector('#key-hint-instance-a')?.textContent,
  ).toContain('new region')
  expect(save().disabled).toBe(true)
  expect(mocks.updateInstance).not.toHaveBeenCalled()
  await set('key', 'after')
  await act(async () => save().click())
  await flush()
  expect(mocks.updateInstance).toHaveBeenCalledWith('StepFun', 'instance-a', {
    base_url: 'https://private.invalid/step',
    api_key: 'after',
  })
})

it('edits an unselected candidate locally, preserves it across refresh, and submits only the selected declarations', async () => {
  mocks.instances.mockResolvedValue([instance()])
  mocks.models.mockResolvedValue([presets[0]])
  mocks.instanceCatalog.mockResolvedValue(snapshot)
  mocks.importModels.mockResolvedValue({ added: [presets[1]], skipped: [] })
  await render()
  await clickCatalog('Manage models')
  expect(
    document.querySelector('dialog button[aria-label="Edit Existing"]'),
  ).toBeNull()
  const edit = async () => {
    const button = document.querySelector<HTMLButtonElement>(
      'dialog button[aria-label="Edit Example A"]',
    )!
    await act(async () => button.click())
    await flush()
    return document.querySelector<HTMLFormElement>('dialog form')!
  }
  let form = await edit()
  expect(
    form.querySelector<HTMLInputElement>('input[id$="-name"]')?.disabled,
  ).toBe(true)
  const tokens = form.querySelector<HTMLInputElement>('input[type=number]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(tokens, '16384')
    tokens.dispatchEvent(new Event('input', { bubbles: true }))
    form.querySelector<HTMLButtonElement>('[id$="-tools"]')!.click()
    form.querySelector<HTMLButtonElement>('[id$="-image2text"]')!.click()
  })
  await act(async () =>
    form.querySelector<HTMLButtonElement>('button[type=submit]')!.click(),
  )
  await flush()
  expect(document.querySelector('dialog')?.textContent).toContain('Edited')
  expect(
    document
      .querySelector('[aria-label="Example A"]')
      ?.getAttribute('aria-checked'),
  ).toBe('false')
  expect(mocks.importModels).not.toHaveBeenCalled()
  mocks.instanceCatalog.mockResolvedValue({
    ...snapshot,
    version: 'c'.repeat(64),
  })
  await clickCatalog('Check presets')
  form = await edit()
  expect(
    form.querySelector<HTMLInputElement>('input[type=number]')?.value,
  ).toBe('16384')
  await act(async () =>
    form.querySelector<HTMLButtonElement>('[id$="-tools"]')!.click(),
  )
  await act(async () =>
    form
      .querySelector<HTMLButtonElement>('button[type=button]:not([role])')!
      .click(),
  )
  await flush()
  await selectCatalogModel('Example A')
  await clickCatalog('Add selected (1)')
  await confirm()
  expect(mocks.importModels).toHaveBeenCalledExactlyOnceWith(
    'OpenAI',
    'instance-a',
    {
      remote: false,
      version: 'c'.repeat(64),
      models: [
        {
          model_name: 'Example A',
          model_types: ['chat', 'image2text'],
          max_tokens: 16384,
          is_tools: true,
        },
      ],
    },
  )
  expect(mocks.editModel).not.toHaveBeenCalled()
  expect(mocks.addModel).not.toHaveBeenCalled()
})

it('refreshes untouched fields, keeps the pending name and never transfers a key to a changed endpoint', async () => {
  const current = instance('primary')
  mocks.instances.mockResolvedValue([current])
  mocks.updateInstance.mockResolvedValue({})
  await render(current.id)
  const field = (prefix: string) =>
    container.querySelector<HTMLInputElement>(`#${prefix}-instance-a`)!
  await vi.waitFor(() => expect(field('name')).toBeTruthy())
  const set = async (prefix: string, value: string) =>
    act(async () => {
      const input = field(prefix)
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const refresh = async (row: typeof current) => {
    mocks.instances.mockResolvedValue([row])
    await act(async () => {
      await client.refetchQueries({
        queryKey: modelProviderKeys.instances('OpenAI'),
      })
    })
    await flush()
  }
  await set('name', 'backup')
  await set('key', 'local-replacement')
  await refresh({ ...current, instance_name: 'upstream' })
  expect(field('name').value).toBe('backup')
  expect(field('key').value).toBe('local-replacement')
  await refresh({
    ...current,
    base_url: 'https://updated.invalid',
    region: 'zone-b',
  })
  expect(field('name').value).toBe('backup')
  expect(field('url').value).toBe('https://updated.invalid')
  expect(field('region').value).toBe('zone-b')
  expect(field('key').value).toBe('')
  await act(async () => field('name').form!.requestSubmit())
  await flush()
  expect(mocks.updateInstance).toHaveBeenCalledExactlyOnceWith(
    'OpenAI',
    current.id,
    { instance_name: 'backup' },
  )
})

it('keeps unclassified models editable without verification or a default capability', async () => {
  const pending = {
    ...model,
    model_types: [],
    effective_status: 'inactive',
    extra: { verify: 'success' },
  }
  mocks.instances.mockResolvedValue([instance()])
  mocks.models.mockResolvedValue([pending])
  mocks.editModel.mockImplementation(async () => {
    const saved = { ...model, model_types: ['embedding'] }
    mocks.models.mockResolvedValue([saved])
    return saved
  })
  await render()
  await vi.waitFor(async () => {
    await flush()
    expect(container.textContent).toContain('Type needed')
    expect(container.textContent).not.toContain('Connection off')
    expect(
      container.querySelector(
        'button[aria-label$="Edit this model to choose a type."]',
      ),
    ).not.toBeNull()
  })
  const trigger = container.querySelector<HTMLButtonElement>(
    '[aria-label="Edit model"]',
  )!
  expect(trigger.disabled).toBe(false)
  await act(async () => trigger.click())
  const dialog = document.querySelector('dialog[open]')!
  const types = [...dialog.querySelectorAll<HTMLLabelElement>('fieldset label')]
  expect(dialog.querySelector('fieldset [aria-checked="true"]')).toBeNull()
  const embedding = types
    .find((label) => label.textContent === 'Embedding')!
    .querySelector<HTMLButtonElement>('[role=checkbox]')!
  await act(async () => embedding.click())
  await act(async () =>
    dialog.querySelector<HTMLButtonElement>('[type=submit]')!.click(),
  )
  await flush()
  expect(mocks.verifyInstance).not.toHaveBeenCalled()
  expect(mocks.editModel).toHaveBeenCalledExactlyOnceWith(
    'OpenAI',
    'instance-a',
    model.id,
    {
      model_name: model.name,
      model_types: ['embedding'],
      max_tokens: 0,
      is_tools: false,
    },
  )
  await vi.waitFor(async () => {
    await flush()
    expect(container.textContent).not.toContain('Type needed')
  })
})
