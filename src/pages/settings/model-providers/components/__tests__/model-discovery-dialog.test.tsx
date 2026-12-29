import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  ModelDiscoveryDialog,
  supportsModelDiscovery,
} from '../model-discovery-dialog'
import { useAuthStore } from '@/stores/auth'
import { apiClient, APIError } from '@/api/client'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import i18n, { changeLanguage } from '@/locales/i18n'

const mocks = vi.hoisted(() => ({
  discover: vi.fn(),
  verify: vi.fn(),
  create: vi.fn(),
  draft: vi.fn(),
}))
vi.mock('@/api/llm-providers', () => ({
  modelProvidersAPI: {
    discoverModels: mocks.discover,
    verifyConnection: mocks.verify,
    createInstance: mocks.create,
    createDraft: mocks.draft,
  },
}))
const model = (name: string, display: string, source = 'remote') => ({
  model_name: name,
  display_name: display,
  model_types: ['chat', 'image2text'],
  max_tokens: 0,
  is_tools: true,
  features: ['thinking'],
  source,
})
const rows = [
  model('stable-a', 'First model'),
  model('stable-b', 'Second model', 'static'),
]
let root: Root, container: HTMLDivElement, client: QueryClient
let native: ReturnType<typeof stubNativeDialog>
const close = vi.fn()
const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.textContent === label,
  )!
const click = async (element: HTMLElement) => {
  await act(async () => element.click())
}
const change = async (id: string, value: string) => {
  await act(async () => {
    const input = document.getElementById(id)!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const changeCustomModelName = (value: string) =>
  change(
    [...document.querySelectorAll('label')].find(
      (label) => label.textContent === 'Model name',
    )!.htmlFor,
    value,
  )
const choose = (label: string) =>
  click(
    document.querySelector<HTMLButtonElement>(
      `[role=checkbox][aria-label="${label}"]`,
    )!,
  )
const render = async (configureManually?: () => void, initialKey?: string) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog
          provider="Ollama"
          close={close}
          configureManually={configureManually}
          initialKey={initialKey}
        />
      </QueryClientProvider>,
    ),
  )
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.resetAllMocks()
  native = stubNativeDialog()
  useAuthStore.setState({ user: { id: 'discovery-owner' } as never })
  apiClient.setAuthToken('discovery-owner')
  await changeLanguage('en-US')
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  mocks.discover.mockResolvedValue({
    items: rows,
    total: 2,
    page: 1,
    page_size: 100,
  })
  mocks.verify.mockResolvedValue({
    verified: true,
    model_name: 'stable-a',
    model_type: 'chat',
  })
  mocks.create.mockResolvedValue({ id: 'created' })
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  apiClient.setAuthToken(null)
  native.restore()
  vi.unstubAllGlobals()
})

it('keeps discovery separate from registration and verifies the selected typed candidate before atomic creation', async () => {
  await render()
  await change('discovery-instance-name', '  test connection  ')
  await change('discovery-key', 'synthetic-private-key')
  await click(button('Find models'))
  expect(mocks.discover).toHaveBeenCalledWith(
    'Ollama',
    {
      api_key: 'synthetic-private-key',
      base_url: 'http://127.0.0.1:11434',
      region: '',
    },
    1,
    expect.any(AbortSignal),
  )
  expect(mocks.create).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('Vision')
  expect(document.body.textContent).toContain('Tool calling')
  expect(document.body.textContent).toContain('Reasoning')
  expect(document.body.textContent).toContain('2 models selected')
  expect(mocks.verify).not.toHaveBeenCalled()
  const results = rows.map(({ model_name }) => ({
    verified: true,
    model_name,
    model_type: 'chat',
  }))
  mocks.verify.mockResolvedValueOnce({ ...results[0], results })
  expect(button('Save').disabled).toBe(true)
  await click(button('Test connection'))
  const candidate = {
    api_key: 'synthetic-private-key',
    base_url: 'http://127.0.0.1:11434',
    region: '',
    model_ids: [],
    custom_models: rows.map(
      ({ model_name, model_types, max_tokens, is_tools }) => ({
        model_name,
        model_types,
        max_tokens,
        is_tools,
      }),
    ),
  }
  expect(mocks.verify).toHaveBeenCalledWith(
    'Ollama',
    candidate,
    expect.any(AbortSignal),
  )
  expect(document.body.textContent).toContain('Connection verified')
  await click(button('Save'))
  expect(mocks.create).toHaveBeenCalledWith(
    'Ollama',
    { instance_name: 'test connection', ...candidate },
    expect.any(AbortSignal),
  )
  expect(close).toHaveBeenCalledOnce()
  expect(JSON.stringify(client.getQueryCache().getAll())).not.toContain(
    'synthetic-private-key',
  )
})

it('shows pending, safe failure and confirmed empty distinctly and retries without registering models', async () => {
  let reject!: (error: Error) => void
  mocks.discover.mockReturnValueOnce(
    new Promise((_resolve, fail) => {
      reject = fail
    }),
  )
  await render()
  await click(button('Find models'))
  expect(document.body.textContent).toContain('Finding models')
  expect(document.body.textContent).not.toContain('No models found')
  await act(async () =>
    reject(new Error('secret provider error synthetic-private-key')),
  )
  expect(document.body.textContent).toContain('Could not find models')
  expect(document.body.textContent).not.toContain('secret provider error')
  expect(document.body.textContent).not.toContain('No models found')
  mocks.discover.mockResolvedValueOnce({
    items: [],
    total: 0,
    page: 1,
    page_size: 100,
  })
  await click(button('Retry'))
  expect(document.body.textContent).toContain('No models found')
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})

it('invalidates verification after a selection change and discards candidates after credentials change', async () => {
  await render()
  await change('discovery-instance-name', 'name')
  await click(button('Find models'))
  await choose('Second model')
  await click(button('Test connection'))
  expect(button('Save').disabled).toBe(false)
  await choose('Second model')
  expect(button('Save').disabled).toBe(true)
  expect(document.body.textContent).not.toContain('Connection verified')
  await change('discovery-url', 'http://127.0.0.1:11435')
  expect(document.querySelector('[role=checkbox]')).toBeNull()
  expect(button('Test connection').disabled).toBe(true)
})

it('retains selection across explicit pages and clears private form state on owner changes', async () => {
  mocks.discover.mockResolvedValueOnce({
    items: [rows[0]],
    total: 2000,
    page: 1,
    page_size: 100,
  })
  mocks.discover.mockResolvedValueOnce({
    items: [rows[1]],
    total: 2000,
    page: 2,
    page_size: 100,
  })
  await render()
  await change('discovery-key', 'synthetic-owner-private-key')
  await click(button('Find models'))
  expect(document.body.textContent).toContain('1 / 20')
  expect(document.body.textContent).toContain('1 model selected')
  expect(mocks.verify).not.toHaveBeenCalled()
  await click(button('Next'))
  expect(document.body.textContent).toContain('2 / 20')
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('2 models selected')
  await act(async () =>
    useAuthStore.setState({ user: { id: 'new-owner' } as never }),
  )
  expect(
    (document.getElementById('discovery-key') as HTMLInputElement).value,
  ).toBe('')
  expect(document.querySelector('[role=checkbox]')).toBeNull()
  expect(button('Test connection').disabled).toBe(true)
})

it('aborts discovery on owner changes and ignores the previous owner response', async () => {
  let resolve!: (value: unknown) => void
  mocks.discover.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done
    }),
  )
  await render()
  await change('discovery-key', 'synthetic-old-owner-key')
  await click(button('Find models'))
  const signal = mocks.discover.mock.calls[0][3] as AbortSignal
  await act(async () =>
    useAuthStore.setState({ user: { id: 'next-owner' } as never }),
  )
  expect(signal.aborted).toBe(true)
  await act(async () =>
    resolve({ items: rows, total: 2, page: 1, page_size: 100 }),
  )
  expect(document.querySelector('[role=checkbox]')).toBeNull()
  expect(
    (document.getElementById('discovery-key') as HTMLInputElement).value,
  ).toBe('')
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})

it('offers manual configuration without discovering, verifying or registering models', async () => {
  const configureManually = vi.fn()
  await render(configureManually)
  await click(button('Configure manually'))
  expect(configureManually).toHaveBeenCalledOnce()
  expect(close).not.toHaveBeenCalled()
  expect(mocks.discover).not.toHaveBeenCalled()
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})

it('searches only the current page and clears the explicit cross-page selection', async () => {
  const many = Array.from({ length: 12 }, (_, index) =>
    model(`model-${index}`, `Model ${index}`),
  )
  mocks.discover.mockResolvedValueOnce({
    items: many,
    total: 101,
    page: 1,
    page_size: 100,
  })
  mocks.discover.mockResolvedValueOnce({
    items: [rows[1]],
    total: 101,
    page: 2,
    page_size: 100,
  })
  await render()
  await change('discovery-instance-name', 'Selected connection')
  await click(button('Find models'))
  expect(document.body.textContent).toContain('12 models selected')
  await click(button('Clear selection'))
  const search = document.querySelector<HTMLInputElement>('input[type=search]')!
  expect(search.getAttribute('aria-label')).toBe('Search models on this page')
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search, 'model-11')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(document.querySelectorAll('[role=checkbox]')).toHaveLength(1)
  await click(button('Select page results'))
  expect(document.body.textContent).toContain('1 model selected')
  await click(button('Next'))
  // Search is local. Only opening the next page preselects new results.
  expect(
    document
      .querySelector('[aria-label="Second model"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
  expect(mocks.discover).toHaveBeenCalledTimes(2)
  expect(document.body.textContent).toContain('2 models selected')
  await click(button('Clear selection'))
  expect(document.body.textContent).not.toContain('1 model selected')
  expect(button('Test connection').disabled).toBe(true)
  expect(button('Save').disabled).toBe(true)
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})

it('keeps the picker open when its background is clicked and toggles a row once', async () => {
  await render()
  await click(button('Find models'))
  await click(button('Clear selection'))
  const text = [...document.querySelectorAll('span')].find(
    (element) => element.textContent === 'First model',
  )!
  await click(text)
  expect(document.body.textContent).toContain('1 model selected')
  expect(
    document
      .querySelector('[aria-label="First model"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
  await click(document.querySelector('dialog')!)
  expect(close).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('1 model selected')
  await choose('First model')
  expect(button('Test connection').disabled).toBe(true)
})

it('uses the registered LocalAI endpoint default without sharing credentials across providers', async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog provider="LocalAI" close={close} />
      </QueryClientProvider>,
    ),
  )
  expect(
    (document.getElementById('discovery-url') as HTMLInputElement).value,
  ).toBe('http://localhost:8080')
  await change('discovery-key', 'synthetic-localai-key')
  await render()
  expect(
    (document.getElementById('discovery-url') as HTMLInputElement).value,
  ).toBe('http://127.0.0.1:11434')
  expect(
    (document.getElementById('discovery-key') as HTMLInputElement).value,
  ).toBe('')
})

it('enables only providers with an implemented discovery contract', () => {
  expect(supportsModelDiscovery('Gemini')).toBe(true)
  for (const provider of [
    'Ollama',
    'Fish Audio',
    'Jina',
    'Tongyi-Qianwen',
    'NVIDIA',
    'MinerU',
    'OpenRouter',
    'HuggingFace',
    'OpenAI-API-Compatible',
    'New API',
    'FunASR',
    'RAGcon',
    'VLLM',
    'LM-Studio',
    'Xinference',
    'LocalAI',
    'BaiduYiyan',
    'VolcEngine',
  ])
    expect(supportsModelDiscovery(provider)).toBe(true)
  for (const provider of [
    'Tencent Cloud',
    'Google Cloud',
    'GPUStack',
    'PaddleOCR',
    'XunFei Spark',
  ]) {
    expect(supportsModelDiscovery(provider)).toBe(false)
  }
})

it('keeps the 100-model bound across pages and restores selection after an explicit clear', async () => {
  mocks.discover.mockResolvedValueOnce({
    items: Array.from({ length: 100 }, (_, index) =>
      model(`bounded-${index}`, `Bounded ${index}`),
    ),
    total: 101,
    page: 1,
    page_size: 100,
  })
  mocks.discover.mockResolvedValueOnce({
    items: [rows[0]],
    total: 101,
    page: 2,
    page_size: 100,
  })
  await render()
  await click(button('Find models'))
  expect(button('Select page results').disabled).toBe(true)
  expect(document.body.textContent).toContain('100 models selected')
  await click(button('Next'))
  expect(button('Select page results').disabled).toBe(true)
  expect(
    document.querySelector<HTMLButtonElement>('[role=checkbox]')!.disabled,
  ).toBe(true)
  await click(button('Clear selection'))
  expect(button('Select page results').disabled).toBe(false)
  await click(button('Select page results'))
  expect(document.body.textContent).toContain('1 model selected')
})

it('discovers VolcEngine without an endpoint and verifies and saves the exact selected official IDs', async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog provider="VolcEngine" close={close} />
      </QueryClientProvider>,
    ),
  )
  expect(button('Find models').disabled).toBe(true)
  await change('discovery-key', 'synthetic-ark-key')
  await change('discovery-instance-name', 'Ark connection')
  await click(button('Find models'))
  expect(mocks.discover).toHaveBeenCalledWith(
    'VolcEngine',
    {
      api_key: 'synthetic-ark-key',
      base_url: 'https://ark.cn-beijing.volces.com/api/v3',
      region: '',
    },
    1,
    expect.any(AbortSignal),
  )
  expect(mocks.create).not.toHaveBeenCalled()
  await choose('Second model')
  await click(button('Test connection'))
  const candidate = mocks.verify.mock.calls[0][1]
  expect(candidate).toEqual({
    api_key: 'synthetic-ark-key',
    base_url: 'https://ark.cn-beijing.volces.com/api/v3',
    region: '',
    model_ids: [],
    custom_models: [
      {
        model_name: 'stable-a',
        model_types: ['chat', 'image2text'],
        max_tokens: 0,
        is_tools: true,
      },
    ],
  })
  await click(button('Save'))
  expect(mocks.create).toHaveBeenCalledWith(
    'VolcEngine',
    { instance_name: 'Ark connection', ...candidate },
    expect.any(AbortSignal),
  )
})

it('mixes multiple manual drafts with discovered models, deduplicates names and keeps failed candidates for retry', async () => {
  await render()
  await change('discovery-instance-name', 'Mixed connection')
  await click(button('Find models'))
  await choose('Second model')
  await click(button('Add custom model'))
  await changeCustomModelName(' stable-a ')
  await click(button('Add to selection'))
  expect(document.querySelector('[role=alert]')?.textContent).toContain(
    'already',
  )
  expect(mocks.verify).not.toHaveBeenCalled()
  await changeCustomModelName(' local-custom ')
  const vision = [...document.querySelectorAll('label')].find(
    (item) => item.textContent === 'Vision',
  )!
  await click(vision.querySelector('[role=checkbox]')!)
  await click(button('Add to selection'))
  expect(document.activeElement).toBe(button('Add custom model'))
  expect(
    document
      .querySelector('[aria-label="local-custom"]')
      ?.getAttribute('aria-checked'),
  ).toBe('true')
  await click(button('Add custom model'))
  await changeCustomModelName('second-custom')
  await click(button('Add to selection'))
  expect(document.body.textContent).toContain('3 models selected')
  expect(mocks.create).not.toHaveBeenCalled()
  mocks.verify.mockRejectedValueOnce(Error('private vendor details'))
  await click(button('Test connection'))
  expect(document.body.textContent).not.toContain('private vendor details')
  expect(document.body.textContent).toContain('3 models selected')
  await click(button('Test connection'))
  const candidate = mocks.verify.mock.calls.at(-1)![1]
  expect(candidate.model_ids).toEqual([])
  expect(candidate.custom_models.slice(1)).toEqual([
    {
      model_name: 'local-custom',
      model_types: ['chat', 'image2text'],
      max_tokens: 0,
      is_tools: false,
    },
    {
      model_name: 'second-custom',
      model_types: ['chat'],
      max_tokens: 0,
      is_tools: false,
    },
  ])
  mocks.create.mockRejectedValueOnce(Error('private save details'))
  await click(button('Save'))
  expect(close).not.toHaveBeenCalled()
  expect(document.body.textContent).not.toContain('private save details')
  expect(document.body.textContent).toContain('3 models selected')
  expect(button('Save').disabled).toBe(true)
  await click(button('Test connection'))
  await click(button('Save'))
  expect(mocks.create.mock.calls.at(-1)![1]).toEqual({
    instance_name: 'Mixed connection',
    ...candidate,
  })
  expect(close).toHaveBeenCalledOnce()
})

it('keeps manual drafts through discovery failure and deduplicates a later remote result without replacing manual capabilities', async () => {
  await render()
  await click(button('Add custom model'))
  await changeCustomModelName('stable-a')
  await click(button('Add to selection'))
  mocks.discover.mockRejectedValueOnce(Error('network failure'))
  await click(button('Find models'))
  expect(document.body.textContent).toContain('1 model selected')
  await click(button('Retry'))
  expect(document.querySelector('[aria-label="First model"]')).toBeNull()
  expect(document.body.textContent).toContain('2 models selected')
  await click(button('Test connection'))
  expect(mocks.verify.mock.calls[0][1].custom_models).toEqual([
    {
      model_name: 'stable-a',
      model_types: ['chat'],
      max_tokens: 0,
      is_tools: false,
    },
    {
      model_name: 'stable-b',
      model_types: ['chat', 'image2text'],
      max_tokens: 0,
      is_tools: true,
    },
  ])
})

it('opens as a side panel and looks for models at once for a key it was opened with', async () => {
  await act(async () =>
    root.render(
      <StrictMode>
        <QueryClientProvider client={client}>
          <ModelDiscoveryDialog
            provider="Ollama"
            initialKey="catalog-pasted-key"
            close={close}
          />
        </QueryClientProvider>
      </StrictMode>,
    ),
  )
  expect(document.querySelector('dialog')?.dataset.placement).toBe('side')
  expect(mocks.discover).toHaveBeenCalledExactlyOnceWith(
    'Ollama',
    expect.objectContaining({ api_key: 'catalog-pasted-key' }),
    1,
    expect.any(AbortSignal),
  )
  expect(document.body.textContent).toContain('First model')
  // Finding models registers nothing and verifies nothing.
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})

it('starts discovery when a key is pasted into the empty credential field, and only then', async () => {
  await render()
  expect(mocks.discover).not.toHaveBeenCalled()
  const paste = (text: string) =>
    act(async () => {
      const event = new Event('paste', { bubbles: true, cancelable: true })
      Object.assign(event, { clipboardData: { getData: () => text } })
      document.getElementById('discovery-key')!.dispatchEvent(event)
    })
  await paste('  pasted-key  ')
  expect(mocks.discover).toHaveBeenCalledExactlyOnceWith(
    'Ollama',
    expect.objectContaining({ api_key: 'pasted-key' }),
    1,
    expect.any(AbortSignal),
  )
  expect(
    (document.getElementById('discovery-key') as HTMLInputElement).value,
  ).toBe('pasted-key')
  // Pasting into a field that already holds a key edits it; no second lookup.
  await paste('more')
  expect(mocks.discover).toHaveBeenCalledOnce()
})

it.each(['', 'synthetic-credential'])(
  'preserves the optional VLLM credential for discovery, verification and creation (%#)',
  async (key) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ModelDiscoveryDialog provider="VLLM" close={close} />
        </QueryClientProvider>,
      ),
    )
    await change('discovery-instance-name', 'Local')
    if (key) await change('discovery-key', key)
    await click(button('Find models'))
    await choose('Second model')
    await click(button('Test connection'))
    await click(button('Save'))
    for (const action of [mocks.discover, mocks.verify, mocks.create]) {
      expect(action.mock.calls[0].slice(0, 2)).toEqual([
        'VLLM',
        expect.objectContaining({ api_key: key }),
      ])
    }
  },
)

it('waits for both New API credentials and invalidates verification after editing a selected discovery result', async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog
          provider="New API"
          initialKey="fixture"
          close={close}
        />
      </QueryClientProvider>,
    ),
  )
  expect(mocks.discover).not.toHaveBeenCalled()
  expect(button('Find models').disabled).toBe(true)
  await change('discovery-url', 'https://gateway.invalid/proxy/v1')
  await change('discovery-instance-name', 'Test gateway')
  await click(button('Find models'))
  await choose('Second model')
  await click(button('Test connection'))
  expect(button('Save').disabled).toBe(false)
  await click(
    document.querySelector<HTMLButtonElement>(
      'button[aria-label="Edit stable-a"]',
    )!,
  )
  const edit = document.querySelector('form')!
  const labels = [...edit.querySelectorAll('label')]
  expect(labels.some((label) => label.textContent === 'Video')).toBe(false)
  const vision = labels.find((label) => label.textContent === 'Vision')!
  await click(vision.querySelector<HTMLElement>('[role=checkbox]')!)
  await click(edit.querySelector('button[type=submit]')!)
  expect(button('Save').disabled).toBe(true)
  expect(document.body.textContent).toContain('1 model selected')
  await click(button('Test connection'))
  expect(mocks.verify.mock.calls.at(-1)![1].custom_models).toEqual([
    {
      model_name: 'stable-a',
      model_types: ['chat'],
      max_tokens: 0,
      is_tools: true,
    },
  ])
  await click(button('Save'))
  expect(mocks.create.mock.calls.at(-1)![1].custom_models).toEqual(
    mocks.verify.mock.calls.at(-1)![1].custom_models,
  )
})

it('reserves just the connection name in the discovery-only form without sending credentials', async () => {
  const saved = vi.fn()
  const draft = {
    id: 'a'.repeat(32),
    provider_name: 'New API',
    instance_name: 'Reserved',
  }
  mocks.draft.mockResolvedValue(draft)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog
          provider="New API"
          initialKey="fixture"
          close={close}
          onSaved={saved}
        />
      </QueryClientProvider>,
    ),
  )
  await change('discovery-instance-name', '  Reserved  ')
  await click(button('Save name only'))
  expect(mocks.draft).not.toHaveBeenCalled()
  await click(button('Confirm'))
  await vi.waitFor(() => expect(saved).toHaveBeenCalledExactlyOnceWith(draft))
  expect(mocks.draft).toHaveBeenCalledWith('New API', 'Reserved')
  expect(mocks.discover).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
  expect(mocks.verify).not.toHaveBeenCalled()
})

it.each([
  ['FunASR', 'https://speech.invalid/proxy/v1', '', 'sensevoice'],
  ['RAGcon', 'https://connect.ragcon.com/v1', 'synthetic-key', 'whisper-1'],
])(
  'discovers and saves a speech deployment on %s',
  async (provider, base, key, deployment) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ModelDiscoveryDialog provider={provider} close={close} />
        </QueryClientProvider>,
      ),
    )
    const url = document.getElementById('discovery-url') as HTMLInputElement
    expect(url.value).toBe(provider === 'FunASR' ? '' : base)
    expect(url.autocomplete).toBe('new-password')
    expect(button('Find models').disabled).toBe(true)
    expect(mocks.discover).not.toHaveBeenCalled()
    if (key) {
      expect(button('Find models').disabled).toBe(true)
      await change('discovery-key', key)
    }
    await change('discovery-url', '')
    expect(button('Find models').disabled).toBe(true)
    await change('discovery-url', base)
    const item = {
      model_name: deployment,
      model_types: ['speech2text'],
      is_tools: false,
      max_tokens: 8192,
    }
    mocks.discover
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({
        items: [
          { ...item, source: 'remote', display_name: deployment, features: [] },
        ],
        total: 1,
        page: 1,
        page_size: 100,
      })
    await click(button('Find models'))
    expect(mocks.create).not.toHaveBeenCalled()
    await click(button('Find models'))
    expect(
      document.querySelector('[role=checkbox]')?.getAttribute('aria-checked'),
    ).toBe('true')
    await change('discovery-instance-name', 'audio')
    await click(button('Test connection'))
    const candidate = {
      api_key: key,
      base_url: base,
      region: '',
      model_ids: [],
      custom_models: [item],
    }
    expect(mocks.verify).toHaveBeenCalledWith(
      provider,
      candidate,
      expect.any(AbortSignal),
    )
    await click(button('Save'))
    expect(mocks.create).toHaveBeenCalledWith(
      provider,
      { instance_name: 'audio', ...candidate },
      expect.any(AbortSignal),
    )
  },
)

it('keeps only checked names and safe reasons through failure, mixed success, and a changed selection', async () => {
  await render()
  const name = document.getElementById(
    'discovery-instance-name',
  ) as HTMLInputElement
  expect(name.required).toBe(true)
  expect(
    name.labels?.[0]
      ?.querySelector('[aria-hidden]')
      ?.classList.contains('text-danger-fg'),
  ).toBe(true)
  expect(name.classList.contains('bg-sunken')).toBe(true)
  await change(name.id, 'staged')
  await click(button('Find models'))
  expect(document.body.textContent).toContain('2 models selected')
  expect(mocks.verify).not.toHaveBeenCalled()
  const failed = {
    verified: false,
    attempted: true,
    model_name: 'stable-b',
    model_type: 'chat',
    reason: 'timeout',
  }
  const passed = { verified: true, model_name: 'stable-a', model_type: 'chat' }
  mocks.verify
    .mockRejectedValueOnce(
      new APIError(400, '400', 'private', {
        results: [
          { ...failed, model_name: 'stable-a', reason: 'empty' },
          failed,
        ],
      }),
    )
    .mockResolvedValueOnce({ ...passed, results: [passed, failed] })
  await click(button('Test connection'))
  expect(document.body.textContent).not.toContain('private')
  expect(document.body.textContent).toContain('no usable answer')
  expect(document.body.textContent).toContain('The connection test timed out')
  expect(button('Save').disabled).toBe(true)
  await click(button('Test connection'))
  expect(document.body.textContent).toContain('Some models passed')
  expect(document.body.textContent).toContain('Last test passed')
  expect(document.body.textContent).not.toContain('no usable answer')
  expect(document.body.textContent).not.toContain('Connection verified')
  expect(button('Save').disabled).toBe(false)
  await choose('Second model')
  expect(document.body.textContent).not.toContain('Last test passed')
  expect(document.body.textContent).not.toContain('Some models passed')
  expect(button('Save').disabled).toBe(true)
})

it('merges only new names across refresh, retry and staged drafts, keeping deliberate exclusions', async () => {
  const stage = vi.fn()
  const open = (
    staged?: Parameters<typeof ModelDiscoveryDialog>[0]['staged'],
  ) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ModelDiscoveryDialog
            provider="Ollama"
            close={close}
            stageOnly
            staged={staged}
            onStage={stage}
          />
        </QueryClientProvider>,
      ),
    )
  await open()
  await click(button('Find models'))
  await choose('First model')
  mocks.discover.mockRejectedValueOnce(new Error('private supplier details'))
  await click(button('Find models'))
  expect(document.body.textContent).toContain('1 model selected')
  expect(document.body.textContent).not.toContain('private supplier details')
  const extra = model('new', 'New deployment')
  mocks.discover.mockResolvedValue({
    items: [...rows, extra],
    total: 3,
    page: 1,
    page_size: 100,
  })
  await click(button('Retry'))
  expect(document.body.textContent).toContain('2 models selected')
  const checked = (name: string) =>
    document
      .querySelector(`[aria-label="${name}"]`)
      ?.getAttribute('aria-checked')
  expect(checked('First model')).toBe('false')
  expect(checked('Second model')).toBe('true')
  expect(checked('New deployment')).toBe('true')
  await choose('Second model')
  expect(mocks.verify).not.toHaveBeenCalled()
  await click(button('Test connection'))
  expect(mocks.verify.mock.calls[0][1].custom_models).toEqual([
    expect.objectContaining({ model_name: 'new' }),
  ])
  await click(button(i18n.t('settings.models.batch.stage')))
  expect(stage).toHaveBeenCalledOnce()
  const [input, discovery] = stage.mock.calls[0]
  await open({ kind: 'create', id: 'staged', input, discovery })
  await click(button('Find models'))
  expect(checked('First model')).toBe('false')
  expect(checked('Second model')).toBe('false')
  expect(checked('New deployment')).toBe('true')
  await click(button('Clear selection'))
  await click(button('Find models'))
  expect(document.body.textContent).toContain('0 models selected')
  await change('discovery-url', 'http://127.0.0.1:11435')
  await click(button('Find models'))
  expect(document.body.textContent).toContain('3 models selected')
  expect(mocks.create).not.toHaveBeenCalled()
})

it('preserves compatible discovery capabilities through verification and registration', async () => {
  const provider = 'OpenAI-API-Compatible'
  const api_key = 'synthetic-private-key'
  const base_url = 'http://127.0.0.1:8123/edge/v1'
  const items = [
    ['chat', 'image2text'],
    ['speech2text'],
    ['tts'],
    ['embedding'],
    ['rerank'],
  ].map((model_types, index) => ({
    model_name: 'deployment-' + index,
    model_types,
    max_tokens: 8192,
    is_tools: false,
  }))
  mocks.discover.mockResolvedValueOnce({
    items: items.map((item) => ({
      ...item,
      display_name: item.model_name,
      source: 'remote',
      features: [],
    })),
    total: items.length,
    page: 1,
    page_size: 100,
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog provider={provider} close={close} />
      </QueryClientProvider>,
    ),
  )
  await change('discovery-instance-name', 'typed')
  await change('discovery-url', base_url)
  await change('discovery-key', api_key)
  await click(button('Find models'))
  expect(mocks.discover).toHaveBeenCalledWith(
    provider,
    { api_key, base_url, region: '' },
    1,
    expect.any(AbortSignal),
  )
  expect(mocks.create).not.toHaveBeenCalled()
  expect(mocks.verify).not.toHaveBeenCalled()
  const results = items.map(({ model_name, model_types }) => ({
    verified: true,
    model_name,
    model_type: model_types[0],
  }))
  mocks.verify.mockResolvedValueOnce({ ...results[0], results })
  await click(button('Test connection'))
  const candidate = {
    api_key,
    base_url,
    region: '',
    model_ids: [],
    custom_models: items,
  }
  expect(mocks.verify).toHaveBeenCalledWith(
    provider,
    candidate,
    expect.any(AbortSignal),
  )
  await click(button('Save'))
  expect(mocks.create).toHaveBeenCalledWith(
    provider,
    { instance_name: 'typed', ...candidate },
    expect.any(AbortSignal),
  )
})

it('keeps NVIDIA hosted and private NIM inventories and credentials separate', async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog provider="NVIDIA" close={close} />
      </QueryClientProvider>,
    ),
  )
  expect(
    (document.getElementById('discovery-url') as HTMLInputElement).value,
  ).toBe('https://integrate.api.nvidia.com/v1')
  expect(button('Find models').disabled).toBe(true)
  await change('discovery-key', 'fixture-token')
  await click(button('Find models'))
  expect(mocks.discover).toHaveBeenCalledWith(
    'NVIDIA',
    {
      api_key: 'fixture-token',
      base_url: 'https://integrate.api.nvidia.com/v1',
      region: '',
    },
    1,
    expect.any(AbortSignal),
  )
  expect(document.body.textContent).toContain('2 models selected')
  await change('discovery-url', 'https://private.test/nim/v1')
  expect(
    (document.getElementById('discovery-key') as HTMLInputElement).value,
  ).toBe('')
  expect(document.body.textContent).not.toContain('2 models selected')
  await click(button('Find models'))
  expect(mocks.discover).toHaveBeenLastCalledWith(
    'NVIDIA',
    { api_key: '', base_url: 'https://private.test/nim/v1', region: '' },
    1,
    expect.any(AbortSignal),
  )
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})

it('discovers one deployed HuggingFace model at the service root without inferring or leaking credentials', async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog
          provider="HuggingFace"
          initialKey=""
          close={close}
        />
      </QueryClientProvider>,
    ),
  )
  expect(button('Find models').disabled).toBe(true)
  expect(document.getElementById('discovery-region')).toBeNull()
  expect(
    document.getElementById('discovery-url')?.getAttribute('aria-describedby'),
  ).toBe('inference-url-hint')
  expect(document.getElementById('inference-url-hint')?.textContent).toContain(
    '/info',
  )
  const url = 'https://engine.invalid/tei'
  const item = {
    model_name: 'org/rank',
    model_types: ['rerank'],
    max_tokens: 512,
    is_tools: false,
  }
  const inventory = {
    items: [
      { ...item, display_name: 'org/rank', features: [], source: 'remote' },
    ],
    total: 1,
    page: 1,
    page_size: 100,
  }
  mocks.discover.mockResolvedValue(inventory)
  await change('discovery-url', url)
  await change('discovery-instance-name', 'Ranker')
  await click(button('Find models'))
  expect(mocks.discover).toHaveBeenCalledWith(
    'HuggingFace',
    { api_key: '', base_url: url, region: '' },
    1,
    expect.any(AbortSignal),
  )
  expect(document.body.textContent).toContain('org/rank')
  expect(button('Test connection').disabled).toBe(true)
  expect(mocks.verify).not.toHaveBeenCalled()
  await change('discovery-key', 'fixture-api')
  await click(button('Find models'))
  mocks.verify.mockResolvedValueOnce({
    verified: true,
    model_name: item.model_name,
    model_type: 'rerank',
  })
  await click(button('Test connection'))
  expect(mocks.verify.mock.calls.at(-1)?.[1].custom_models).toEqual([item])
  await click(button('Save'))
  expect(mocks.create.mock.calls.at(-1)?.[1]).toMatchObject({
    base_url: url,
    api_key: 'fixture-api',
    custom_models: [item],
  })
})

it.each(['Jina', 'Tongyi-Qianwen'])(
  'retains unselected %s edits only for the current source and carries them to verification',
  async (provider) => {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <ModelDiscoveryDialog provider={provider} close={close} />
        </QueryClientProvider>,
      ),
    )
    expect(button('Find models').disabled).toBe(provider === 'Tongyi-Qianwen')
    expect(document.querySelector('#discovery-region') !== null).toBe(
      provider === 'Tongyi-Qianwen',
    )
    await change('discovery-instance-name', 'Catalog')
    await change('discovery-key', 'source-credential')
    await click(button('Find models'))
    await choose('First model')
    await choose('Second model')
    await click(
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="Edit stable-a"]',
      )!,
    )
    const editor = document.querySelector('form')!
    const tools = editor.querySelector<HTMLButtonElement>('[id$="-tools"]')!
    expect(tools.getAttribute('aria-checked')).toBe('true')
    await click(tools)
    await change(
      editor.querySelector<HTMLInputElement>('input[type=number]')!.id,
      '32768',
    )
    await click(editor.querySelector('button[type=submit]')!)
    await click(button('Find models'))
    expect(
      document
        .querySelector('[aria-label="First model"]')
        ?.getAttribute('aria-checked'),
    ).toBe('false')
    const candidate = document
      .querySelector('[aria-label="First model"]')
      ?.closest('li')
    expect(candidate?.textContent).toContain('Edited')
    expect(candidate?.textContent).toContain('32,768')
    await choose('First model')
    await click(button('Test connection'))
    expect(mocks.verify.mock.calls.at(-1)![1].custom_models).toEqual([
      {
        model_name: 'stable-a',
        model_types: ['chat', 'image2text'],
        max_tokens: 32768,
        is_tools: false,
      },
    ])
    await change('discovery-url', 'https://other.invalid/v1')
    expect(
      document.querySelector<HTMLInputElement>('#discovery-key')!.value,
    ).toBe('')
    expect(document.querySelector('[aria-label="First model"]')).toBeNull()
    await change('discovery-key', 'other-credential')
    await click(button('Find models'))
    await choose('Second model')
    await click(button('Test connection'))
    expect(mocks.verify.mock.calls.at(-1)![1].custom_models).toEqual([
      {
        model_name: 'stable-a',
        model_types: ['chat', 'image2text'],
        max_tokens: 0,
        is_tools: true,
      },
    ])
    expect(mocks.create).not.toHaveBeenCalled()
  },
)

it('keeps a typed name and an explicitly cleared key when a late discovery response arrives', async () => {
  let resolve!: (value: unknown) => void
  mocks.discover.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done
    }),
  )
  await render(undefined, 'initial-credential')
  expect(mocks.discover).toHaveBeenCalledOnce()
  await change('discovery-instance-name', 'typed name')
  await change('discovery-key', '')
  const signal = mocks.discover.mock.calls[0][3] as AbortSignal
  expect(signal.aborted).toBe(true)
  await render(undefined, 'refreshed-credential')
  await act(async () =>
    resolve({ items: rows, total: 2, page: 1, page_size: 100 }),
  )
  const value = (id: string) =>
    (document.getElementById(id) as HTMLInputElement).value
  expect(value('discovery-instance-name')).toBe('typed name')
  expect(value('discovery-key')).toBe('')
  expect(document.querySelector('[role=checkbox]')).toBeNull()
  expect(mocks.discover).toHaveBeenCalledOnce()
  expect(mocks.verify).not.toHaveBeenCalled()
  expect(mocks.create).not.toHaveBeenCalled()
})

it('binds Gemini verification and registration to callable IDs and the selected endpoint', async () => {
  const choices = rows.map((row, index) => ({
    ...row,
    model_name: `gemini-${index}`,
    display_name: 'Same title',
    model_types: ['chat'],
    source: 'remote',
  }))
  mocks.discover.mockResolvedValue({
    items: choices,
    total: 2,
    page: 1,
    page_size: 100,
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelDiscoveryDialog provider="Gemini" close={close} />
      </QueryClientProvider>,
    ),
  )
  expect(button('Find models').disabled).toBe(true)
  await change('discovery-key', 'synthetic-first-key')
  await change('discovery-url', 'https://private.invalid/proxy')
  expect(button('Find models').disabled).toBe(true)
  await change('discovery-instance-name', 'Gemini')
  await change('discovery-key', 'synthetic-second-key')
  await click(button('Find models'))
  expect(document.body.textContent).toContain('gemini-0')
  expect(document.body.textContent).toContain('gemini-1')
  const toggles = document.querySelectorAll<HTMLButtonElement>(
    '[role=checkbox][aria-label="Same title"]',
  )
  expect(toggles).toHaveLength(2)
  await click(toggles[0])
  mocks.verify.mockResolvedValue({
    verified: true,
    model_name: 'gemini-1',
    model_type: 'chat',
  })
  await click(button('Test connection'))
  const candidate = {
    api_key: 'synthetic-second-key',
    base_url: 'https://private.invalid/proxy',
    region: '',
    model_ids: [],
    custom_models: [
      {
        model_name: 'gemini-1',
        model_types: ['chat'],
        max_tokens: 0,
        is_tools: true,
      },
    ],
  }
  expect(mocks.verify.mock.calls[0][1]).toEqual(candidate)
  await click(button('Save'))
  expect(mocks.create).toHaveBeenCalledWith(
    'Gemini',
    { instance_name: 'Gemini', ...candidate },
    expect.any(AbortSignal),
  )
})
