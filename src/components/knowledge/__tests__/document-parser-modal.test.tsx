import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ChunkMethodModal } from '../ChunkMethodModal'
import { useDocumentParserModal } from '@/hooks/use-document-parser-modal'
import { documentKeys } from '@/hooks/use-document-request'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import type { TenantModel } from '@/api/llm-provider-types'
import { useAuthStore } from '@/stores/auth'
import { apiClient } from '@/api/client'
import { setProductLanguage } from '@/locales/i18n'
import { requireParserDocument } from '@/api/knowledge-document-parser'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
let root: Root
let container: HTMLDivElement
let client: QueryClient
let modal: ReturnType<typeof useDocumentParserModal>
let datasetId: string
let runtime: 'python' | 'go'
let wire: ReturnType<typeof canonical>
let calls: { method: string; url: URL; body: unknown }[]
let tenantModels: TenantModel[]
let respond: (url: URL, init?: RequestInit) => Promise<Response>
const originalScrollIntoView = Element.prototype.scrollIntoView

const pipelineId = 'a'.repeat(32)
function canonical(extra: Record<string, unknown> = {}) {
  return {
    id: 'doc-1',
    dataset_id: 'kb-1',
    name: 'source.txt',
    type: 'doc',
    size: 90,
    chunk_method: 'naive',
    pipeline_id: null as string | null,
    parser_config: {
      chunk_token_num: 512,
      delimiter: '\n',
      overlapped_percent: 10,
      image_context_size: 600,
      table_context_size: 900,
      mineru_lang: 'Turkish',
      parent_child: { use_parent_child: true, children_delimiter: '\n#' },
      raptor: { use_raptor: false, historical: null },
      opaque: { preserve: 1 },
    } as Record<string, unknown>,
    status: '0',
    run: 'DONE',
    chunk_count: 2,
    token_count: 12,
    progress: 1,
    update_time: 1,
    ...extra,
  }
}
function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}
function Harness() {
  const owner = useDocumentParserModal(datasetId)
  useLayoutEffect(() => {
    modal = owner
  }, [owner])
  return (
    <ChunkMethodModal
      open={owner.open}
      document={owner.document}
      onClose={owner.close}
      datasetId={datasetId}
      tenantId="owner"
      actorKey={owner.actorKey}
      session={owner.session}
      errorKey={owner.errorKey}
      isLoading={owner.busy}
      onSubmit={owner.submit}
    />
  )
}
async function render() {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    ),
  )
}
async function open(extra: Record<string, unknown> = {}) {
  await act(async () =>
    modal.show(
      requireParserDocument(
        canonical(extra),
        'kb-1',
        String(extra.id ?? 'doc-1'),
      ),
    ),
  )
}
async function input(element: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
function numeric(label: string) {
  const el = [...document.querySelectorAll('label')].find(
    (item) => item.textContent?.trim() === label,
  )
  expect(el, label).toBeDefined()
  const control = el!.control
  expect(control).toBeInstanceOf(HTMLInputElement)
  expect(control).toHaveProperty('type', 'number')
  return control as HTMLInputElement
}
async function save() {
  const form = document.querySelector('form')!
  await act(async () =>
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    ),
  )
}
async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
// Saves, readbacks, invalidations and catalog pages land on later macrotasks
// with no bounded duration, so wait for the observable outcome instead of a
// fixed delay. The bound only detects hangs; under the full parallel suite a
// render can take seconds, so it and the tests' own timeout leave room.
vi.setConfig({ testTimeout: 30_000 })
async function waitForState(check: () => void) {
  await vi.waitFor(
    async () => {
      await flush()
      check()
    },
    { timeout: 20_000 },
  )
}
// Cache state settles before observers are notified on a later macrotask, so
// one more flush renders it. Reads start while the opening act flushes effects.
async function waitForCatalog() {
  await waitForState(() => expect(client.isFetching()).toBe(0))
  await flush()
}
// A superseded save still settles; anchor "nothing else happens" checks on that.
async function waitForSaveSettled() {
  await waitForState(() => expect(client.isMutating()).toBe(0))
  await flush()
}
const writes = () => calls.filter((call) => call.method === 'PATCH')

beforeEach(async () => {
  Element.prototype.scrollIntoView = () => {}
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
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
  await setProductLanguage('en-US')
  useAuthStore.setState({ token: 'actor-one', user: { id: 'owner' } as never })
  apiClient.setAuthToken('actor-one')
  tenantModels = []
  datasetId = 'kb-1'
  runtime = 'python'
  wire = canonical()
  calls = []
  respond = async (url, init) => {
    if (url.pathname.endsWith('/agents'))
      return response({
        code: 0,
        message: 'success',
        data: { canvas: [], total: 0 },
      })
    if (init?.method === 'PATCH') {
      const patch = JSON.parse(String(init.body))
      wire = {
        ...wire,
        parser_config: { ...wire.parser_config, ...patch.parser_config },
        ...(patch.pipeline_id !== undefined
          ? { pipeline_id: patch.pipeline_id }
          : {}),
        ...(patch.chunk_method !== undefined
          ? { chunk_method: patch.chunk_method }
          : {}),
      }
      return response({ code: 0, message: 'success', data: wire })
    }
    return response({ code: 0, message: 'success', data: { docs: [wire] } })
  }
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    const parsed = new URL(String(url))
    const method = init?.method ?? 'GET'
    if (method === 'GET' && parsed.pathname.endsWith('/api/v1/language')) {
      expect(new Headers(init?.headers).has('Authorization')).toBe(false)
      return response({ code: 0, data: { language: runtime } })
    }
    if (method === 'GET' && parsed.pathname.endsWith('/api/v1/pipelines')) {
      expect(parsed.searchParams.get('type')).toBe('builtin')
      return response({
        code: 0,
        data: {
          total: 5,
          canvas: ['general', 'qa', 'picture', 'table', 'tag'].map((id) => ({
            id,
            title: id,
            // A stale catalog cannot restore tag. A supported but disabled
            // method should still be visible in the Go reader.
            enabled: runtime === 'go' ? id !== 'table' : id !== 'tag',
          })),
        },
      })
    }
    if (method === 'GET' && parsed.pathname.endsWith('/api/v1/users/me/models'))
      return response({
        code: 0,
        data: { tenant_id: 'tenant-1', parser_ids: '' },
      })
    if (
      method === 'GET' &&
      ['/api/v1/models'].some((path) => parsed.pathname.endsWith(path))
    )
      // The shared PDF selector inventory is separate from document request assertions.
      return response({
        code: 0,
        message: 'success',
        data: {
          items: tenantModels,
          total: tenantModels.length,
          page: 1,
          page_size: 100,
        },
      })
    calls.push({
      method,
      url: parsed,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    })
    return respond(parsed, init)
  })
  container = document.createElement('div')
  document.body.append(container)
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  root = createRoot(container)
  await render()
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
  apiClient.setAuthToken(null)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Element.prototype.scrollIntoView = originalScrollIntoView
})

it('loads the Go canvas catalog, saves its parser ID, and reads the document back', async () => {
  runtime = 'go'
  const { chunk_method, ...fields } = wire
  const stored = { ...fields, parser_id: chunk_method }
  respond = async (url, init) => {
    if (init?.method === 'PATCH') {
      stored.parser_id = JSON.parse(String(init.body)).parser_id
      return response({ code: 0, message: 'success', data: stored })
    }
    expect(url.searchParams.get('id')).toBe(wire.id)
    return response({ code: 0, message: 'success', data: { docs: [stored] } })
  }
  await open(stored)
  await waitForCatalog()
  const selector = document.querySelector<HTMLButtonElement>(
    '[role="combobox"][aria-label="Chunk method"]',
  )!
  expect(selector.textContent).toContain('General')
  await act(async () => selector.click())
  const options = () => [
    ...document.querySelectorAll<HTMLElement>('[role="option"][data-value]'),
  ]
  await waitForState(() => {
    expect(options().map((option) => option.dataset.value)).toEqual([
      'naive',
      'qa',
      'table',
    ])
  })
  expect(options().some((option) => option.dataset.value === 'tag')).toBe(false)
  expect(options().at(-1)?.getAttribute('aria-disabled')).toBe('true')
  await act(async () =>
    options()
      .find((option) => option.dataset.value === 'qa')!
      .click(),
  )
  await save()
  await waitForState(() => expect(modal.open).toBe(false))
  expect(calls.map(({ method }) => method)).toEqual(['PATCH', 'GET'])
  expect(writes()[0].body).toEqual({ parse_type: 1, parser_id: 'qa' })
  expect(stored.parser_id).toBe('qa')
})

it('only patches the document trigger while keeping the knowledge base grouping controls separate', async () => {
  await open()
  await waitForCatalog()
  const trigger = document.querySelector<HTMLButtonElement>(
    '[role="switch"][aria-label*="RAPTOR"]',
  )!
  expect(trigger.getAttribute('aria-checked')).toBe('false')
  await act(async () => trigger.click())
  await save()
  await waitForState(() => expect(modal.open).toBe(false))
  expect(calls.map(({ method }) => method)).toEqual(['PATCH', 'GET'])
  expect(writes()[0].body).toEqual({
    parser_config: { raptor: { do_raptor: true } },
  })
})

it('opens actual nested children and percent units; no-op mounts no defaults into a PATCH', async () => {
  await open()
  const overlap = numeric('Overlap percentage')
  expect(overlap.value).toBe('10')
  const thumb = overlap
    .closest('[data-slot="form-item"]')!
    .querySelector('input[type="range"]')!
  expect(thumb.getAttribute('aria-labelledby')).toBe(overlap.labels![0].id)
  expect(thumb.getAttribute('aria-valuetext')).toBe('10%')
  expect(
    [...document.querySelectorAll<HTMLInputElement>('input')].find(
      (input) => input.value === '\\n#',
    ),
  ).not.toBeNull()
  // Submission is gated until the API runtime has been resolved.
  await waitForCatalog()
  const submit = document.querySelector<HTMLButtonElement>(
    'button[type="submit"][form="document-parser-draft"]',
  )!
  expect(submit.disabled).toBe(false)
  await act(async () => submit.click())
  expect(writes()).toHaveLength(0)
  expect(modal.open).toBe(false)
})

it('shows a legacy model and replaces only the document model through the canonical PATCH', async () => {
  const modelId = '5'.repeat(32)
  tenantModels = [
    {
      id: modelId,
      name: 'replacement',
      provider_id: 'provider',
      provider_name: 'OpenAI',
      instance_id: 'instance',
      instance_name: 'default',
      model_types: ['chat'],
      status: 'active',
      effective_status: 'active',
      max_tokens: 8192,
      is_tools: false,
    },
  ]
  wire.parser_config = {
    llm_id: 'glm-5-turbo@ZHIPU-AI',
    opaque: { keep: true },
  }
  await open({
    parser_config: structuredClone(wire.parser_config),
  })
  const label = [...document.querySelectorAll('label')].find(
    (item) => item.textContent === 'Document parsing model',
  )!
  expect(label.parentElement!.textContent).toContain('glm-5-turbo')
  await waitForCatalog()
  await act(async () =>
    label
      .parentElement!.querySelector<HTMLButtonElement>('[role=combobox]')!
      .click(),
  )
  await waitForState(() =>
    expect(
      [...document.querySelectorAll('[role=option]')].map((item) =>
        item.getAttribute('data-value'),
      ),
    ).toContain(modelId),
  )
  const option = [
    ...document.querySelectorAll<HTMLElement>('[role=option]'),
  ].find((item) => item.getAttribute('data-value') === modelId)!
  expect(option).toBeDefined()
  await act(async () => option.click())
  await save()
  await waitForSaveSettled()
  expect(writes()).toHaveLength(1)
  expect(writes()[0].body).toEqual({ parser_config: { llm_id: modelId } })
  expect(wire.parser_config).toEqual({
    llm_id: modelId,
    opaque: { keep: true },
  })
  await open(wire)
  expect(document.body.textContent).toContain('replacement')
  await save()
  expect(writes()).toHaveLength(1)
})

it('an explicit overlap edit submits only that field and preserves unrelated historical configuration', async () => {
  await open()
  await input(numeric('Overlap percentage'), '20')
  await save()
  await waitForState(() => expect(modal.open).toBe(false))
  expect(writes()).toHaveLength(1)
  expect(writes()[0].body).toEqual({
    parser_config: { overlapped_percent: 0.2 },
  })
  expect(wire.parser_config.image_context_size).toBe(600)
  expect(wire.parser_config.table_context_size).toBe(900)
  expect(wire.parser_config.mineru_lang).toBe('Turkish')
  expect(wire.status).toBe('0')
})

it.each([
  ['14.6', '15', 0.15],
  ['28.999', '29', 0.29],
  ['91', '90', 0.9],
])(
  'stores the same whole percent as shown after entering %s',
  async (value, display, wireValue) => {
    await open()
    await input(numeric('Overlap percentage'), value)
    // The field keeps what is typed and settles it on leaving, as pressing Save
    // does in a browser.
    expect(numeric('Overlap percentage').value).toBe(value)
    await act(async () =>
      numeric('Overlap percentage').dispatchEvent(
        new FocusEvent('focusout', { bubbles: true }),
      ),
    )
    expect(numeric('Overlap percentage').value).toBe(display)
    await save()
    await waitForState(() => expect(modal.open).toBe(false))
    expect(writes()[0].body).toEqual({
      parser_config: { overlapped_percent: wireValue },
    })
  },
)

it.each([
  [0.1, '10'],
  [0.3, '30'],
  [1, '1'],
  [10, '10'],
])(
  'displays stored overlap %s without changing its wire representation',
  async (value, display) => {
    await open({ parser_config: { overlapped_percent: value } })
    expect(numeric('Overlap percentage').value).toBe(display)
    await save()
    expect(writes()).toHaveLength(0)
  },
)

it('a config failure independently reads the original document, invalidates every original scope and retains a safe editable draft', async () => {
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  respond = async (_url, init) =>
    init?.method === 'PATCH'
      ? response(
          {
            code: 'DOCUMENT_UPDATE_INVALID',
            retcode: 102,
            retmsg: 'SECRET SQL DSL TOKEN',
            data: { outcome: 'unchanged' },
          },
          400,
        )
      : response({ code: 0, message: 'success', data: { docs: [wire] } })
  await open()
  await input(numeric('Overlap percentage'), '20')
  await save()
  await waitForState(() =>
    expect(document.body.textContent).toContain(
      'Check the parser selection and configuration.',
    ),
  )
  expect(modal.open).toBe(true)
  expect(numeric('Overlap percentage').value).toBe('20')
  expect(document.body.textContent).not.toContain('SECRET')
  expect(calls.map((call) => call.method)).toEqual(['PATCH', 'GET'])
  const keys = invalidate.mock.calls.map(([input]) => input?.queryKey)
  for (const key of [
    documentKeys.datasetLists('kb-1'),
    documentKeys.filter('kb-1'),
    documentKeys.detail('doc-1'),
    documentKeys.standaloneDetail('doc-1'),
    documentKeys.documentChunks('doc-1'),
    documentKeys.documentChunkList('doc-1'),
    knowledgeKeys.detail('kb-1'),
  ])
    expect(keys).toContainEqual(key)
})

it('unknown outcome and malformed acknowledgment remain errors even after a legal readback', async () => {
  for (const kind of ['unknown', 'malformed']) {
    respond = async (_url, init) =>
      init?.method === 'PATCH'
        ? kind === 'unknown'
          ? response(
              {
                code: 'DOCUMENT_UPDATE_OUTCOME_UNKNOWN',
                retcode: 500,
                data: { outcome: 'unknown' },
              },
              500,
            )
          : response({
              code: 0,
              message: 'success',
              data: { ...wire, id: 'wrong' },
            })
        : response({ code: 0, message: 'success', data: { docs: [wire] } })
    await open()
    await input(numeric('Overlap percentage'), '20')
    await save()
    // Reopening cleared the previous pass's feedback, so this is a new outcome.
    await waitForState(() =>
      expect(document.body.textContent).toContain('could not be confirmed'),
    )
    expect(modal.open).toBe(true)
    expect(numeric('Overlap percentage').value).toBe('20')
  }
  expect(writes()).toHaveLength(2)
})

it('duplicate submits issue one request; Escape/reopen and same-dataset document switches ignore the late result', async () => {
  let release!: (response: Response) => void
  const held = new Promise<Response>((resolve) => {
    release = resolve
  })
  respond = async (_url, init) =>
    init?.method === 'PATCH'
      ? held
      : response({ code: 0, message: 'success', data: { docs: [wire] } })
  await open()
  await input(numeric('Overlap percentage'), '20')
  await save()
  await save()
  expect(writes()).toHaveLength(1)
  await act(async () =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ),
  )
  expect(modal.open).toBe(false)
  await open({ id: 'doc-2', parser_config: { overlapped_percent: 0.3 } })
  await input(numeric('Overlap percentage'), '25')
  release(response({ code: 0, message: 'success', data: wire }))
  await waitForSaveSettled()
  expect(modal.open).toBe(true)
  expect(modal.document?.id).toBe('doc-2')
  expect(numeric('Overlap percentage').value).toBe('25')
  expect(document.querySelector('[role="alert"]')).toBeNull()
})

it('credential and route changes close their old owner and suppress stale feedback while retaining original invalidation', async () => {
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  let release!: (response: Response) => void
  respond = async () =>
    new Promise<Response>((resolve) => {
      release = resolve
    })
  await open()
  await input(numeric('Overlap percentage'), '20')
  await save()
  await act(async () => useAuthStore.setState({ token: 'actor-two' }))
  expect(modal.open).toBe(false)
  datasetId = 'kb-2'
  await render()
  release(
    response(
      {
        code: 'DOCUMENT_UPDATE_INVALID',
        retcode: 102,
        data: { outcome: 'unchanged' },
      },
      400,
    ),
  )
  await waitForSaveSettled()
  expect(modal.open).toBe(false)
  expect(document.querySelector('[role="alert"]')).toBeNull()
  expect(
    invalidate.mock.calls.map(([input]) => input?.queryKey),
  ).toContainEqual(documentKeys.datasetLists('kb-1'))
  expect(calls).toHaveLength(1)
})

it('retains a selected pipeline outside the first page, uses real owner/category and never bootstraps Agent detail', async () => {
  respond = async (url) => {
    expect(url.pathname.endsWith('/agents')).toBe(true)
    const page = Number(url.searchParams.get('page'))
    return response({
      code: 0,
      message: 'success',
      data: {
        total: 51,
        canvas:
          page === 1
            ? [
                {
                  id: 'b'.repeat(32),
                  title: 'Visible foreign team',
                  tenant_id: 'foreign',
                  user_id: 'owner',
                  canvas_category: 'dataflow_canvas',
                },
              ]
            : [
                {
                  id: pipelineId,
                  title: 'Owned pipeline',
                  tenant_id: 'owner',
                  user_id: 'foreign',
                  canvas_category: 'dataflow_canvas',
                },
              ],
      },
    })
  }
  await open({ pipeline_id: pipelineId })
  await waitForCatalog()
  await waitForState(() =>
    expect(
      document.querySelector<HTMLInputElement>('input[role="combobox"]')?.value,
    ).toBe('Owned pipeline'),
  )
  expect(document.body.textContent).not.toContain('Visible foreign team')
  expect(calls.some((call) => call.url.searchParams.get('page') === '2')).toBe(
    true,
  )
  expect(
    calls.every(
      (call) =>
        call.url.searchParams.get('canvas_category') === 'dataflow_canvas',
    ),
  ).toBe(true)
  await save()
  expect(writes()).toHaveLength(0)
})

it('a missing or failed catalog preserves the retained pipeline ID and draft, with a safe unavailable state', async () => {
  for (const failure of [false, true]) {
    respond = async () =>
      failure
        ? response({ code: 102, message: 'SECRET DSL', data: null }, 500)
        : response({
            code: 0,
            message: 'success',
            data: { total: 0, canvas: [] },
          })
    await open({ pipeline_id: pipelineId })
    // The failure pass reuses the cached catalog and refetches it on mount.
    await waitForCatalog()
    expect(document.body.textContent).toContain(pipelineId)
    expect(document.body.textContent).toContain('selection is retained')
    expect(document.body.textContent).not.toContain('SECRET')
    expect(modal.document?.pipeline_id).toBe(pipelineId)
  }
})

it('switching from a pipeline to its retained builtin sends an explicit mode change and keeps its stored configuration', async () => {
  wire = canonical({ pipeline_id: pipelineId })
  await open({ pipeline_id: pipelineId })
  await waitForCatalog()
  const builtin = document.querySelector<HTMLButtonElement>('[role="radio"]')!
  await act(async () => builtin.click())
  await waitForState(() =>
    expect(
      document.querySelector<HTMLButtonElement>(
        '[role="combobox"][aria-label="Chunk method"]',
      )?.disabled,
    ).toBe(false),
  )
  await save()
  await waitForState(() => expect(modal.open).toBe(false))
  expect(writes()[0].body).toEqual({ chunk_method: 'naive', pipeline_id: '' })
  expect(wire.parser_config.opaque).toEqual({ preserve: 1 })
})

it('document MinerU fields retain both additional accepted languages and avoid submitting display defaults', async () => {
  for (const language of ['Bulgarian', 'Turkish']) {
    await open({
      parser_config: { layout_recognize: 'MinerU', mineru_lang: language },
    })
    expect(document.body.textContent).toContain(language)
    await save()
    expect(writes()).toHaveLength(0)
  }
})

it('a background refresh of the same document does not replace the open snapshot or draft', async () => {
  await open()
  await input(numeric('Overlap percentage'), '20')
  wire = canonical({ parser_config: { overlapped_percent: 0.3 } })
  await render()
  expect(numeric('Overlap percentage').value).toBe('20')
  expect(modal.document?.parser_config?.overlapped_percent).toBe(10)
})

const flowRows = [pipelineId, 'b'.repeat(32)].map((id, i) => ({
  id,
  title: i ? 'Other pipeline' : 'My pipeline',
  tenant_id: 'owner',
  canvas_category: 'dataflow_canvas',
}))
function graph(size: number) {
  return {
    components: {
      File: { obj: { component_name: 'File', params: {} } },
      split: {
        obj: {
          component_name: 'TokenChunker',
          params: { chunk_token_size: size, outputs: { text: 'x' } },
        },
      },
    },
  }
}
async function openParameters() {
  const summary = [...document.querySelectorAll('summary')].find(
    (s) => s.textContent === 'Pipeline parameters',
  )
  expect(summary).toBeDefined()
  await act(async () => summary!.click())
}
const tokenSize = () =>
  document.querySelector<HTMLInputElement>('details input[type=number]')
async function selectOther() {
  const field = document.querySelector<HTMLInputElement>(
    'input[role=combobox]',
  )!
  await act(async () => {
    field.focus()
    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  const other = () =>
    [...document.querySelectorAll<HTMLElement>('[role=option]')].find(
      (row) => row.textContent === 'Other pipeline',
    )
  await waitForState(() => expect(other()).toBeTruthy())
  await act(async () => other()!.click())
}
function mockFlows(first: () => Promise<Response>) {
  const original = respond
  respond = async (url, init) => {
    if (url.pathname.endsWith('/agents'))
      return response({ code: 0, data: { canvas: flowRows, total: 2 } })
    if (url.pathname.endsWith('/agents/' + pipelineId)) return first()
    if (url.pathname.endsWith('/agents/' + flowRows[1].id))
      return response({ code: 0, data: { ...flowRows[1], dsl: graph(501) } })
    return original(url, init)
  }
}

it('lazily resolves a document graph, retries rejected ownership and saves only changed node fields', async () => {
  let tenant = 'foreign'
  mockFlows(async () =>
    response({
      code: 0,
      data: { ...flowRows[0], tenant_id: tenant, dsl: graph(321) },
    }),
  )
  wire = canonical({
    pipeline_id: pipelineId,
    parser_config: {
      split: { chunk_token_size: 213 },
      hidden: { history: 'keep' },
    },
  })
  await open(wire)
  await waitForCatalog()
  expect(calls.every((c) => c.url.pathname.endsWith('/agents'))).toBe(true)
  await openParameters()
  await waitForState(() =>
    expect(document.querySelector('details [role=alert]')).toBeTruthy(),
  )
  expect(tokenSize()).toBeNull()
  tenant = 'owner'
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('details [role=alert] button')!
      .click(),
  )
  await waitForState(() => expect(tokenSize()?.value).toBe('213'))
  await input(tokenSize()!, '109')
  await save()
  await waitForState(() => expect(modal.open).toBe(false))
  expect(writes().map((w) => w.body)).toEqual([
    { parser_config: { split: { chunk_token_size: 109 } } },
  ])
  expect(wire.parser_config.hidden).toEqual({ history: 'keep' })
  expect(calls.at(-1)?.url.searchParams.get('id')).toBe(wire.id)
})

it('discards a changed node on graph switch and ignores a superseded detail response', async () => {
  let resolve!: (r: Response) => void
  const waiting = new Promise<Response>((done) => {
    resolve = done
  })
  mockFlows(() => waiting)
  wire = canonical({
    pipeline_id: pipelineId,
    parser_config: { split: { chunk_token_size: 211 } },
  })
  await open(wire)
  await waitForCatalog()
  await openParameters()
  await waitForState(() =>
    expect(calls.some((c) => c.url.pathname.endsWith(pipelineId))).toBe(true),
  )
  await selectOther()
  await openParameters()
  await waitForState(() => expect(tokenSize()?.value).toBe('501'))
  await act(async () =>
    resolve(response({ code: 0, data: { ...flowRows[0], dsl: graph(341) } })),
  )
  await waitForCatalog()
  expect(tokenSize()?.value).toBe('501')
  await input(tokenSize()!, '182')
  await save()
  await waitForState(() => expect(modal.open).toBe(false))
  expect(writes().map((w) => w.body)).toEqual([
    {
      pipeline_id: flowRows[1].id,
      parser_config: { split: { chunk_token_size: 182 } },
    },
  ])
})

it('loads executable Go builtins on demand and keeps native Python document controls', async () => {
  await open()
  await waitForCatalog()
  expect(document.querySelector('details')).toBeNull()
  await act(async () => modal.close())
  client.clear()
  runtime = 'go'
  const original = respond
  respond = async (url, init) => {
    if (url.pathname.endsWith('/pipelines/naive'))
      return response({ code: 0, data: { dsl: graph(301) } })
    return original(url, init)
  }
  await open()
  await waitForCatalog()
  expect(calls.some((c) => c.url.pathname.endsWith('/pipelines/naive'))).toBe(
    false,
  )
  await openParameters()
  await waitForState(() => expect(tokenSize()?.value).toBe('512'))
  await input(tokenSize()!, '117')
  await save()
  await waitForState(() => expect(modal.open).toBe(false))
  expect(writes().map((w) => w.body)).toEqual([
    { parser_config: { split: { chunk_token_size: 117 } } },
  ])
})

it('previews both delimiter inputs and sends the original unmodified sequences', async () => {
  await open()
  const preview = () =>
    [
      ...document.querySelectorAll('output[aria-label="Delimiter preview"]'),
    ].map((preview) =>
      [...preview.querySelectorAll('code')].map((chip) => chip.textContent),
    )
  expect(preview()).toEqual([['↵'], ['↵', '#']])
  const field = (value: string) =>
    [...document.querySelectorAll<HTMLInputElement>('input')].find(
      (input) => input.value === value,
    )!
  const primary = field('\\n')
  await input(primary, '\\r\\n#`##`#')
  expect(preview()).toEqual([
    ['##', '↵', '#'],
    ['↵', '#'],
  ])
  expect(writes()).toHaveLength(0)
  await input(primary, '\\n`##`;;')
  await input(field('\\n#'), '\\t`END`🍀')
  expect(preview()).toEqual([
    ['##', '↵', ';'],
    ['END', '⇥', '🍀'],
  ])
  await save()
  await waitForSaveSettled()
  expect(writes()).toHaveLength(1)
  expect(writes()[0].body).toEqual({
    parser_config: {
      delimiter: '\n`##`;;',
      children_delimiter: '\t`END`🍀',
    },
  })
})
