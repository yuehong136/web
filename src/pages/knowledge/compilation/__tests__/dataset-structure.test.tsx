import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { compilationAPI } from '@/api/knowledge-compilation'
import { knowledgeIndexAPI, type IndexTrace } from '@/api/knowledge-index'
import { setProductLanguage } from '@/locales/i18n'
import { DatasetStructure } from '../dataset-structure'

vi.mock('../../graph/components/force-graph', () => ({
  ForceGraph: () => null,
}))

let root: Root
let host: HTMLDivElement
let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
const button = (name: string, parent: ParentNode = host) =>
  [...parent.querySelectorAll('button')].find(
    (el) => (el.getAttribute('aria-label') ?? el.textContent)?.trim() === name,
  )
async function click(name: string, parent?: ParentNode) {
  const target = button(name, parent)
  expect(target, name).toBeDefined()
  await act(async () => target!.click())
}
const wait = (assert: () => void) =>
  vi.waitFor(async () => {
    await act(
      async () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    )
    assert()
  })
const graph = (name: string) => ({
  kind: 'knowledge_graph',
  template_name: name,
  template_id: name,
  entities: [
    {
      name: name + ' entity',
      sources: [
        { document_id: 'one', document_name: 'Ledger.pdf', chunk_ids: ['1'] },
      ],
    },
  ],
  relations: [],
})
const data = {
  templates: [graph('Land'), graph('Ocean')],
  kind: 'knowledge_graph',
  can_write: true,
  stale: false,
}
beforeEach(async () => {
  await setProductLanguage('en-US')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(compilationAPI, 'datasetStructure').mockResolvedValue(data)
  vi.spyOn(knowledgeIndexAPI, 'trace').mockResolvedValue({})
  vi.spyOn(knowledgeIndexAPI, 'run').mockResolvedValue({ task_id: 'job' })
  vi.spyOn(knowledgeIndexAPI, 'delete').mockResolvedValue({})
})
async function mount(url = '/?view=structure') {
  router = createMemoryRouter(
    [{ path: '/', element: <DatasetStructure id="kb" /> }],
    { initialEntries: [url] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
}
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  client.clear()
  router?.dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('keeps a deep-link scoped to a saved template and never offers writer actions to readers', async () => {
  vi.mocked(compilationAPI.datasetStructure).mockResolvedValue({
    ...data,
    can_write: false,
  })
  await mount('/?view=structure&kind=graph&template=Ocean')
  await wait(() => expect(host.textContent).toContain('Ocean'))
  expect(host.textContent).not.toContain('Land entity')
  expect(knowledgeIndexAPI.trace).not.toHaveBeenCalled()
  expect(button('Generate')).toBeUndefined()
  expect(button('Delete results')).toBeUndefined()
})
it('recovers from a failed read without showing a false empty state and dispatches the selected type or all', async () => {
  vi.mocked(compilationAPI.datasetStructure)
    .mockRejectedValueOnce(new Error('read failed'))
    .mockResolvedValue({ ...data, stale: true, templates: [] })
  await mount('/?view=structure&kind=mindmap')
  await wait(() => expect(button('Retry')).toBeDefined())
  expect(button('Generate')).toBeUndefined()
  await click('Retry')
  await wait(() => expect(button('Generate')?.disabled).toBe(false))
  expect(host.textContent).toContain('Some source documents changed')
  await click('Generate')
  await wait(() =>
    expect(knowledgeIndexAPI.run).toHaveBeenCalledWith(
      'kb',
      'structure_mindmap',
    ),
  )
  await wait(() => expect(button('Generate all types')?.disabled).toBe(false))
  await click('Generate all types')
  await wait(() =>
    expect(knowledgeIndexAPI.run).toHaveBeenCalledWith('kb', 'structure'),
  )
})
it('stops the active full build with its bound task and no wipe', async () => {
  vi.mocked(knowledgeIndexAPI.trace).mockImplementation(async (_id, job) =>
    job === 'structure' ? ({ progress: 0.5, id: 'all-1' } as IndexTrace) : {},
  )
  await mount()
  await wait(() => expect(host.textContent).toContain('50%'))
  expect(button('Delete results')).toBeUndefined()
  await click('Stop')
  await wait(() =>
    expect(knowledgeIndexAPI.delete).toHaveBeenCalledWith('kb', 'structure', {
      taskId: 'all-1',
      wipe: false,
    }),
  )
})
it('limits a confirmed wipe to the selected type and current task', async () => {
  vi.mocked(knowledgeIndexAPI.trace).mockResolvedValue({
    progress: 1,
    id: 'graph-1',
  } as IndexTrace)
  await mount()
  await wait(() => expect(button('Delete results')?.disabled).toBe(false))
  await click('Delete results')
  await wait(() =>
    expect(document.querySelector('[role=alertdialog]')?.textContent).toContain(
      'Knowledge graph',
    ),
  )
  expect(knowledgeIndexAPI.delete).not.toHaveBeenCalled()
  await click('Delete results', document.querySelector('[role=alertdialog]')!)
  await wait(() =>
    expect(knowledgeIndexAPI.delete).toHaveBeenCalledWith(
      'kb',
      'structure_graph',
      { taskId: 'graph-1', wipe: true },
    ),
  )
})

it('submits full graph keywords without changing the deep link and resets on a new kind', async () => {
  const fetch = vi.mocked(compilationAPI.datasetStructure)
  fetch
    .mockResolvedValueOnce(data)
    .mockResolvedValueOnce({ ...data, templates: [] })
  await mount('/?view=structure&template=Ocean')
  await wait(() => expect(host.textContent).toContain('Ocean'))
  const input = host.querySelector<HTMLInputElement>('[role=search] input')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, '  unresolved  ')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(fetch).toHaveBeenCalledTimes(1)
  await click('Search graph')
  await wait(() => expect(host.textContent).toContain('No connected results'))
  expect(fetch).toHaveBeenLastCalledWith(
    'kb',
    'graph',
    expect.any(AbortSignal),
    'unresolved',
  )
  await click('Back to overview')
  await wait(() => expect(host.textContent).toContain('Ocean'))
  expect(router.state.location.search).toContain('template=Ocean')
  await act(async () => {
    await router.navigate('/?view=structure&kind=mindmap')
  })
  await wait(() =>
    expect(fetch).toHaveBeenLastCalledWith(
      'kb',
      'mindmap',
      expect.any(AbortSignal),
      '',
    ),
  )
})

async function submitWipe() {
  await wait(() => expect(button('Delete results')?.disabled).toBe(false))
  await click('Delete results')
  await wait(() =>
    expect(document.querySelector('[role=alertdialog]')).not.toBeNull(),
  )
  await click('Delete results', document.querySelector('[role=alertdialog]')!)
}

it('retains a failed search wipe until successful retry, then drops only the template and filter', async () => {
  const erase = vi
    .mocked(knowledgeIndexAPI.delete)
    .mockRejectedValueOnce(new Error('Retry this deletion'))
  await mount('/?view=structure&kind=graph&template=Ocean&from=docs')
  await wait(() => expect(host.textContent).toContain('Ocean'))
  const input = host.querySelector('input[type=search]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'unresolved')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  vi.mocked(compilationAPI.datasetStructure).mockResolvedValue({
    ...data,
    templates: [],
  })
  await click('Search graph')
  await wait(() => expect(host.textContent).toContain('No connected results'))
  await submitWipe()
  await wait(() =>
    expect(
      button('Delete results', document.querySelector('[role=alertdialog]')!)
        ?.disabled,
    ).toBe(false),
  )
  expect(router.state.location.search).toContain('template=Ocean')
  expect(
    host.querySelector<HTMLInputElement>('input[type=search]')?.value,
  ).toBe('unresolved')
  await click('Delete results', document.querySelector('[role=alertdialog]')!)
  await wait(() =>
    expect(router.state.location.search).toBe(
      '?view=structure&kind=graph&from=docs',
    ),
  )
  expect(erase).toHaveBeenCalledTimes(2)
  expect(
    host.querySelector<HTMLInputElement>('input[type=search]')?.value,
  ).toBe('')
  expect(compilationAPI.datasetStructure).toHaveBeenLastCalledWith(
    'kb',
    'graph',
    expect.any(AbortSignal),
    '',
  )
})

it('does not reset the next kind when an older deletion completes', async () => {
  let finish!: () => void
  vi.mocked(knowledgeIndexAPI.delete).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({})
      }),
  )
  await mount('/?view=structure&kind=graph&template=Land')
  await submitWipe()
  await act(async () => {
    await router.navigate('/?view=structure&kind=timeline&template=Ocean')
  })
  await wait(() => expect(host.textContent).toContain('Ocean'))
  await act(async () => finish())
  await wait(() => expect(client.isMutating()).toBe(0))
  expect(router.state.location.search).toBe(
    '?view=structure&kind=timeline&template=Ocean',
  )
})
