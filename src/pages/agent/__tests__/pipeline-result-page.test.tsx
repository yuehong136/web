import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import PipelineResultPage from '../pipeline-result'

const trace = vi.hoisted(() => ({
  steps: [] as object[],
  isLoading: false,
  isPlaceholderData: false,
  isError: false,
  refetch: vi.fn(),
}))
vi.mock('@/hooks/use-agent-request', () => ({
  useFetchMessageTrace: () => ({ ...trace, data: trace.steps }),
}))

const step = (component_id: string, progress?: number, message?: string) => ({
  component_id,
  trace: [{ message, progress }],
})
const succeed = (output: unknown) => {
  trace.steps = [step('END', 1, JSON.stringify(output))]
}

let root: Root
let host: HTMLDivElement
let router: ReturnType<typeof createMemoryRouter>
const agentPage = Promise.withResolvers<{ element: null }>()
let phone = false

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  phone = false
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: phone && query.includes('width < 48rem'),
    }),
  )
  Element.prototype.scrollIntoView = vi.fn()
  await setProductLanguage('en-US')
  Object.assign(trace, { isLoading: false, isError: false })
  succeed({
    chunks: [
      {
        doc_type_kwd: 'image',
        img_id: 'preview-image',
        content: 'Image description',
        extension: 'PNG',
      },
    ],
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(search = '') {
  router = createMemoryRouter(
    [
      { path: '/dataflow-result', element: <PipelineResultPage /> },
      { path: '/agent/:id', lazy: () => agentPage.promise },
      { path: '*', element: null },
    ],
    { initialEntries: [`/dataflow-result?agent_id=agent&id=message${search}`] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
}

const named = (role: 'button' | 'radio' | 'link', name: string) =>
  [
    ...document.querySelectorAll<HTMLButtonElement>(
      role === 'radio' ? '[role="radio"]' : role === 'link' ? 'a' : 'button',
    ),
  ].find(
    (element) =>
      (element.getAttribute('aria-label') ?? element.textContent)?.trim() ===
      name,
  )!
const click = (element: HTMLElement) => act(async () => element.click())
const rows = () => [
  ...host.querySelectorAll<HTMLButtonElement>('button[data-chunk]'),
]
const current = () => host.querySelector('[aria-current="true"]')
const heading = () => host.querySelector('h2')?.textContent
const press = (key: string) =>
  act(async () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    ),
  )

it.each(['', '&extension=PNG', '&extension=tiff'])(
  'renders nameless pipeline image results with extension metadata %s',
  async (metadata) => {
    await open(metadata)
    expect(host.textContent).toContain('Image description')
    expect(host.textContent).toContain('preview-image')
    expect(host.textContent).not.toContain('undefined')
    await click(named('radio', 'JSON'))
    expect(host.querySelector('pre')?.textContent).toContain('preview-image')
    expect(host.querySelector('pre')?.textContent).toContain(
      '"extension": "PNG"',
    )
  },
)

it.each(['0', 'false', '["a"]', '{"chunks":[]}'])(
  'displays and enables download for the END output %s',
  async (message) => {
    trace.steps = [step('END', 1, message)]
    await open()
    expect(named('button', 'Download JSON').disabled).toBe(false)
    if (message === '{"chunks":[]}') {
      expect(host.textContent).toContain('This run produced no chunks')
      await click(named('radio', 'JSON'))
    }
    expect(host.querySelector('pre')?.textContent?.replace(/\s/g, '')).toBe(
      message,
    )
  },
)

it.each([
  [undefined, '{"chunks":[{"content":"unconfirmed"}]}'],
  [0.5, '{"chunks":[{"content":"unconfirmed"}]}'],
  [1, '[]'],
  [1, '{}'],
  [1, 'null'],
  [1, 'unconfirmed'],
] as const)(
  'blocks downloads for incomplete or empty END rows (%s, %s)',
  async (progress, message) => {
    trace.steps = [step('END', progress, message)]
    await open()
    expect(named('button', 'Download JSON').disabled).toBe(true)
    expect(host.querySelector('pre')).toBeNull()
    expect(host.textContent).not.toContain('unconfirmed')
  },
)

it.each(['failure', 'denied'])(
  'does not show or download a stale result on %s',
  async (cause) => {
    const [end] = trace.steps as ReturnType<typeof step>[]
    end.trace[0].progress = cause === 'failure' ? -1 : 1
    trace.isError = cause === 'denied'
    await open('&is_read_only=false')
    expect(host.textContent).not.toContain('Image description')
    expect(host.textContent).not.toContain('preview-image')
    expect(named('button', 'Download JSON').disabled).toBe(true)
    expect(host.querySelector('textarea')).toBeNull()
  },
)

it('says why there is no result, and offers the pipeline', async () => {
  const cases = [
    [
      [
        step('Parser:a', -1, '[ERROR]The file is encrypted.'),
        step('END', -1, '[ERROR]The file is encrypted.'),
      ],
      'The file is encrypted.',
    ],
    [[step('Parser:a', -1, '[CANCEL]')], 'It had not finished'],
    [[step('Parser:a', 0.4)], 'still being processed'],
    [[], 'kept for about 30 minutes'],
  ] as const
  for (const [steps, reason] of cases) {
    trace.steps = [...steps]
    await open()
    expect(host.textContent).toContain(reason)
    expect(host.textContent).not.toContain('[ERROR]')
    expect(named('link', 'Open pipeline').getAttribute('href')).toBe(
      '/agent/agent',
    )
    await act(async () => root.unmount())
    root = createRoot(host)
  }
  trace.steps = []
  await open()
  const refresh = named('button', 'Refresh')
  await click(refresh)
  expect(trace.refetch).toHaveBeenCalledOnce()
  // It stays, says that it reads again, and does not drop the focus.
  refresh.focus()
  trace.isLoading = true
  await open()
  expect(document.activeElement).toBe(refresh)
  expect(refresh.getAttribute('aria-busy')).toBe('true')
})

const handbook = {
  name: 'Handbook.pdf',
  chunks: [
    { text: 'Leave policy', doc_type_kwd: 'text', page_num_int: [1] },
    {
      text: '<table><tr><td>Leave days</td></tr></table>',
      doc_type_kwd: 'table',
    },
    { text: 'Travel', doc_type_kwd: 'text', q_4_vec: [1, 2, 3, 4] },
  ],
}

it('names the pipeline and the file, and leaves out totals that are zero', async () => {
  succeed({ ...handbook, chunks: handbook.chunks.slice(0, 2) })
  await open('&agent_title=Ingest&doc_id=doc-1')
  expect(host.querySelector('h1')?.textContent).toBe('Handbook.pdf')
  expect(named('link', 'Ingest').getAttribute('href')).toBe('/agent/agent')
  const totals = host.querySelector('[data-slot="inline-stats"]')!
  expect(totals.textContent).toBe('Chunks2Characters55')
  expect(host.textContent).not.toContain('doc-1')
  await click(named('button', 'Run details'))
  const details = document.querySelector('[role="dialog"]')!
  expect(details.textContent).toContain('Document IDdoc-1')
  expect(named('button', 'Copy Run ID')).toBeDefined()
})

it('reads through the chunks by keyboard and keeps the place in the address', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  succeed(handbook)
  await open()
  // The first chunk is there to read; the address stays as it was opened.
  expect(heading()).toBe('Chunk #1')
  expect(rows().map((row) => row.tabIndex)).toEqual([0, -1, -1])

  rows()[0].focus()
  await press('ArrowDown')
  expect(document.activeElement).toBe(rows()[1])
  expect(heading()).toBe('Chunk #2')
  expect(host.querySelector('.chunk-content table')).not.toBeNull()
  await press('End')
  expect(heading()).toBe('Chunk #3')
  await press('ArrowDown')
  expect(heading()).toBe('Chunk #3')
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(router.state.location.search).toContain('chunk=3')
  expect(router.state.location.search).toContain('id=message')

  await click(named('button', 'Previous chunk'))
  expect(current()).toBe(rows()[1])
  // Stepping on beside the list brings the row into view, and at the end the
  // button keeps the focus.
  vi.mocked(Element.prototype.scrollIntoView).mockClear()
  const next = named('button', 'Next chunk')
  next.focus()
  await click(next)
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([
    rows()[2],
  ])
  expect(next.getAttribute('aria-disabled')).toBe('true')
  expect(document.activeElement).toBe(next)
  await click(next)
  expect(heading()).toBe('Chunk #3')
})

it('does not hold a reader who goes on to the pipeline', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  succeed(handbook)
  await open()
  await click(rows()[1])
  await act(async () => void router.navigate('/agent/agent'))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  await act(async () => agentPage.resolve({ element: null }))
  expect(router.state.location.pathname).toBe('/agent/agent')
})

it('opens the chunk the address names', async () => {
  succeed(handbook)
  await open('&chunk=2')
  expect(heading()).toBe('Chunk #2')
  await act(async () => root.unmount())
  root = createRoot(host)
  await open('&chunk=99')
  expect(heading()).toBe('Chunk #1')
})

it('finds text, marks it, and says when nothing matches', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  succeed(handbook)
  await open()
  const input = host.querySelector<HTMLInputElement>('input[type="search"]')!
  const type = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await vi.advanceTimersByTimeAsync(400)
    })
  await type('leave')
  expect(rows()).toHaveLength(2)
  expect(host.textContent).toContain('2 matches')
  expect(rows()[1].querySelector('mark')?.textContent).toBe('Leave')
  expect(host.querySelector('.chunk-content em')?.textContent).toBe('Leave')

  input.focus()
  await press('ArrowDown')
  expect(document.activeElement).toBe(rows()[0])

  const tables = [...host.querySelectorAll<HTMLElement>('[role="radio"]')].find(
    (radio) => radio.textContent === 'Tables 1',
  )!
  await click(tables)
  expect(rows()).toHaveLength(1)
  await type('nowhere')
  expect(host.textContent).toContain('No matching chunks')
  await click(named('button', 'Show all chunks'))
  expect(rows()).toHaveLength(3)
  expect(input.value).toBe('')
  expect(rows()).toContain(document.activeElement)
})

it('shows the list first on a phone, and a chunk in a sheet over it', async () => {
  phone = true
  succeed(handbook)
  await open()
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(current()).toBeNull()
  await click(rows()[1])
  const sheet = document.querySelector('[role="dialog"]')!
  expect(sheet.textContent).toContain('Chunk #2')
  await click(named('button', 'Next chunk'))
  expect(sheet.textContent).toContain('Chunk #3')
})
