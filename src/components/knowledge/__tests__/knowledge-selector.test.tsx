import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { KnowledgeBaseSelector } from '../KnowledgeBaseSelector'
import { knowledgeAPI } from '@/api/knowledge'
import type { KnowledgeBase } from '@/types/api'
import i18n, { changeLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: {
    knowledgeBase: { list: vi.fn(), get: vi.fn(), byIds: vi.fn() },
  },
}))
const kb = (id: string, embd_id = 'embedding@A') =>
  ({ id, name: id, embd_id, parser_id: 'naive' }) as KnowledgeBase
let root: Root
let container: HTMLDivElement
let client: QueryClient
let selected: string[]
const Probe = ({
  ids = [],
  parserId,
}: {
  ids?: string[]
  parserId?: string
}) => {
  const [value, setValue] = React.useState(ids)
  React.useEffect(() => {
    selected = value
  }, [value])
  return (
    <QueryClientProvider client={client}>
      <KnowledgeBaseSelector
        selectedIds={value}
        knowledgeBases={[]}
        parserId={parserId}
        onChange={setValue}
      />
    </QueryClientProvider>
  )
}
const flush = async (ms = 0) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
const click = async (element: Element | null | undefined) => {
  expect(element).toBeTruthy()
  await act(async () => {
    element!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}
const option = (text: string) =>
  [...document.querySelectorAll('[role="option"]')].find((el) =>
    el.textContent?.includes(text),
  )
const search = async (text: string) => {
  const input = document.querySelector('input[role="combobox"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await flush(350)
  await flush(30)
}

beforeEach(async () => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  Element.prototype.scrollIntoView = vi.fn()
  vi.mocked(knowledgeAPI.knowledgeBase.list)
    .mockReset()
    .mockResolvedValue({ kbs: [kb('original')], total: 1 })
  vi.mocked(knowledgeAPI.knowledgeBase.get).mockReset()
  vi.mocked(knowledgeAPI.knowledgeBase.byIds)
    .mockReset()
    .mockImplementation(async (ids) => ids.map((id) => kb(id)))
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  container.remove()
})
const open = async (ids?: string[], parserId?: string) => {
  await act(async () => root.render(<Probe ids={ids} parserId={parserId} />))
  await click(container.querySelector('button'))
  await flush(20)
}

it('searches remotely, caches a selected search result, and keeps incompatible models disabled', async () => {
  await open()
  await click(option('original'))
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockResolvedValue({
    kbs: [kb('matching'), kb('incompatible', 'embedding@B')],
    total: 2,
  })
  await search('remote')
  expect(knowledgeAPI.knowledgeBase.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ keywords: 'remote', page: 1 }),
  )
  expect(container.textContent).toContain('original')
  expect(option('incompatible')?.getAttribute('aria-disabled')).toBe('true')
  await click(option('matching'))
  expect(selected).toEqual(['original', 'matching'])
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockResolvedValue({
    kbs: [],
    total: 0,
  })
  await search('absent')
  expect(document.body.textContent).toContain('No matching knowledge bases')
  expect(container.textContent).toContain('matching')
})

it('ignores an older search response and keeps search available for an empty result', async () => {
  await open()
  let resolveOld: (value: {
    kbs: KnowledgeBase[]
    total: number
  }) => void = () => {}
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockImplementation(
    ({ keywords } = {}) =>
      keywords === 'old'
        ? new Promise((resolve) => {
            resolveOld = resolve
          })
        : Promise.resolve({ kbs: [], total: 0 }),
  )
  await search('old')
  expect(document.body.textContent).toContain('Searching')
  await search('new')
  await act(async () => resolveOld({ kbs: [kb('obsolete')], total: 1 }))
  await flush()
  expect(option('obsolete')).toBeUndefined()
  expect(document.querySelector('input[role="combobox"]')).toBeTruthy()
})

it('resolves saved selections outside the current page and fails closed while unresolved', async () => {
  let resolveDetail: (value: KnowledgeBase) => void = () => {}
  vi.mocked(knowledgeAPI.knowledgeBase.byIds).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveDetail = (value) => resolve([value])
      }),
  )
  await open(['outside'])
  expect(option('original')?.getAttribute('aria-disabled')).toBe('true')
  await act(async () => resolveDetail(kb('outside', 'embedding@B')))
  await flush(20)
  expect(option('original')?.getAttribute('aria-disabled')).toBe('true')
  expect(knowledgeAPI.knowledgeBase.byIds).toHaveBeenCalledWith(
    ['outside'],
    expect.any(AbortSignal),
  )
  expect(knowledgeAPI.knowledgeBase.get).not.toHaveBeenCalled()
})

it('loads subsequent pages using the server total', async () => {
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockImplementation(
    ({ page } = {}) =>
      Promise.resolve({
        kbs: [kb(page === 2 ? 'page-two' : 'page-one')],
        total: 2,
      }),
  )
  await open()
  await click(
    [...document.querySelectorAll('button')].find(
      (el) => el.textContent === 'More',
    ),
  )
  await flush(20)
  expect(option('page-one')).toBeTruthy()
  expect(option('page-two')).toBeTruthy()
  const pages = vi
    .mocked(knowledgeAPI.knowledgeBase.list)
    .mock.calls.map(([params]) => params)
  expect(pages.map((p) => p?.page)).toEqual([1, 2])
  for (const params of pages) {
    expect(params?.page_size).toBeGreaterThan(0)
    expect(params?.page_size).toBeLessThanOrEqual(100)
  }
  expect(
    [...document.querySelectorAll('button')].some(
      (el) => el.textContent === 'More',
    ),
  ).toBe(false)
  await click(option('page-two'))
  expect(selected).toEqual(['page-two'])
})

it('counts raw rows toward the total and stops on an empty page', async () => {
  const list = vi.mocked(knowledgeAPI.knowledgeBase.list)
  list
    .mockResolvedValueOnce({ kbs: [kb('first')], total: 3 })
    .mockResolvedValueOnce({ kbs: [kb('first')], total: 3 })
    .mockResolvedValueOnce({ kbs: [kb('last')], total: 3 })
  const more = () =>
    [...document.querySelectorAll('button')].find(
      (el) => el.textContent === 'More',
    )
  await open()
  await click(option('first'))
  for (let page = 2; page <= 3; page++) {
    await click(more())
    await flush(20)
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page }))
  }
  expect(options()).toEqual(['first', 'last'])
  expect(more()).toBeUndefined()
  await click(option('last'))
  expect(selected).toEqual(['first', 'last'])
  list.mockResolvedValue({ kbs: [], total: 205 })
  await search('no longer visible')
  expect(more()).toBeUndefined()
  expect(list).toHaveBeenCalledTimes(4)
  expect(selected).toEqual(['first', 'last'])
})

it('retries server failures and refreshes the selector when dataset lists are invalidated', async () => {
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockRejectedValueOnce(
    new Error('private server detail'),
  )
  await open()
  await click(
    [...document.querySelectorAll('button')].find(
      (el) => el.textContent === 'Retry',
    ),
  )
  await flush(30)
  expect(option('original')).toBeTruthy()
  expect(document.body.textContent).not.toContain('private server detail')
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockResolvedValue({
    kbs: [kb('newly-created')],
    total: 1,
  })
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['knowledge', 'list'] })
  })
  await flush(30)
  expect(option('newly-created')).toBeTruthy()
})

const options = () =>
  [...document.querySelectorAll('[role="option"]')].map(
    (el) => el.querySelector('span.flex-1')?.textContent,
  )

it('names a saved choice from outside the page, and never shows its id while waiting', async () => {
  let resolveDetail: (value: KnowledgeBase) => void = () => {}
  vi.mocked(knowledgeAPI.knowledgeBase.byIds).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveDetail = (value) => resolve([value])
      }),
  )
  await act(async () => root.render(<Probe ids={['kb-outside']} />))
  expect(container.textContent).not.toContain('kb-outside')
  await act(async () =>
    resolveDetail({ ...kb('kb-outside'), name: 'Field notes' }),
  )
  await flush(20)
  expect(container.textContent).toContain('Field notes')
  expect(container.textContent).not.toContain('kb-outside')
  expect(knowledgeAPI.knowledgeBase.byIds).toHaveBeenCalledOnce()
  expect(knowledgeAPI.knowledgeBase.list).not.toHaveBeenCalled()
})

it('keeps the rows on screen while the next page and the next search arrive', async () => {
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockResolvedValue({
    kbs: [kb('harbour tides'), kb('mountain notes')],
    total: 3,
  })
  await open()
  let resolvePage: (value: {
    kbs: KnowledgeBase[]
    total: number
  }) => void = () => {}
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockImplementation(
    () => new Promise((resolve) => (resolvePage = resolve)),
  )
  const more = [...document.querySelectorAll('button')].find(
    (el) => el.textContent === 'More',
  )
  await click(more)
  expect(options()).toEqual(['harbour tides', 'mountain notes'])
  expect(more?.isConnected).toBe(true)
  // The page may repeat a row that moved down the list meanwhile.
  await act(async () =>
    resolvePage({ kbs: [kb('mountain notes'), kb('tide tables')], total: 3 }),
  )
  await flush(20)
  expect(options()).toEqual(['harbour tides', 'mountain notes', 'tide tables'])

  // Rows the server would also return stay; the others cannot be chosen.
  await search('tide')
  expect(options()).toEqual(['harbour tides', 'tide tables'])
  await act(async () =>
    resolvePage({
      kbs: [kb('harbour tides'), kb('tide tables'), kb('tide models')],
      total: 3,
    }),
  )
  await flush(20)
  expect(options()).toEqual(['harbour tides', 'tide tables', 'tide models'])
})

it('reads the first page before opening, once', async () => {
  await act(async () => root.render(<Probe />))
  expect(knowledgeAPI.knowledgeBase.list).not.toHaveBeenCalled()
  await act(async () => container.querySelector('button')!.focus())
  await flush(20)
  expect(knowledgeAPI.knowledgeBase.list).toHaveBeenCalledOnce()
  await click(container.querySelector('button'))
  expect(options()).toEqual(['original'])
})

it('reads on past pages that hold only tag sets', async () => {
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockImplementation(
    ({ page } = {}) =>
      Promise.resolve({
        kbs: [
          page === 3
            ? kb('documents')
            : { ...kb(`tags-${page}`), parser_id: 'tag' },
        ],
        total: 3,
      }),
  )
  await open()
  // One turn for each further page: it is asked for once the last is shown.
  await flush(20)
  await flush(20)
  expect(options()).toEqual(['tags-1', 'tags-2', 'documents'])
  expect(option('tags-1')?.getAttribute('aria-disabled')).toBe('true')
  await click(option('tags-1'))
  expect(selected).toEqual([])
  await click(option('documents'))
  expect(selected).toEqual(['documents'])
  expect(knowledgeAPI.knowledgeBase.list).toHaveBeenCalledTimes(3)
})

it('disables only explicitly empty datasets and lets an owner remove saved unavailable choices', async () => {
  const empty = { ...kb('empty'), chunk_num: 0, chunk_count: 0 }
  const legacy = { ...kb('legacy'), parser_id: 'tag' }
  const unknown = { ...kb('projection'), chunk_num: 0 }
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockResolvedValue({
    kbs: [empty, legacy, unknown],
    total: 3,
  })
  await open(['empty', 'legacy'])
  for (const name of ['empty', 'legacy']) {
    await click(option(name))
    expect(option(name)?.getAttribute('aria-disabled')).toBe('true')
    await click(option(name))
    expect(selected).not.toContain(name)
  }
  await click(option('projection'))
  expect(selected).toEqual(['projection'])
})

it('applies availability and the saved model when the selected dataset is outside the page', async () => {
  vi.mocked(knowledgeAPI.knowledgeBase.byIds).mockResolvedValue([kb('saved')])
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockResolvedValue({
    kbs: [
      { ...kb('empty'), chunk_count: 0 },
      kb('different', 'embedding@B'),
      { ...kb('active'), chunk_count: 1 },
    ],
    total: 3,
  })
  await open(['saved'])
  await flush(30)
  for (const name of ['empty', 'different']) {
    expect(option(name)?.getAttribute('aria-disabled')).toBe('true')
    await click(option(name))
  }
  expect(selected).toEqual(['saved'])
  await click(option('active'))
  expect(selected).toEqual(['saved', 'active'])
})

it('offers tag sets by the server filter and lets their models differ', async () => {
  const tags = (id: string, model: string) => ({
    ...kb(id, model),
    parser_id: 'tag',
  })
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockResolvedValue({
    kbs: [tags('topics', 'embedding@A'), tags('regions', 'embedding@B')],
    total: 2,
  })
  await open([], 'tag')
  expect(knowledgeAPI.knowledgeBase.list).toHaveBeenCalledWith(
    expect.objectContaining({ parser_id: 'tag', page: 1 }),
  )
  await click(option('topics'))
  await click(option('regions'))
  expect(selected).toEqual(['topics', 'regions'])
})

it('fills a short menu, retries a failed page on demand, and keeps the later choice', async () => {
  const previousObserver = ResizeObserver
  globalThis.ResizeObserver = class extends previousObserver {
    private readonly report: ResizeObserverCallback
    constructor(report: ResizeObserverCallback) {
      super(report)
      this.report = report
    }
    override observe(target: Element) {
      if (target.matches('[role=listbox]')) this.report([], this)
    }
  }
  const height = vi
    .spyOn(Element.prototype, 'clientHeight', 'get')
    .mockImplementation(function (this: Element) {
      return this.matches('[role=listbox]') ? 180 : 0
    })
  const scroll = vi
    .spyOn(Element.prototype, 'scrollHeight', 'get')
    .mockImplementation(function (this: Element) {
      return this.matches('[role=listbox]')
        ? this.querySelectorAll('[role=option]').length * 52
        : 0
    })
  let tried = false
  const pages: number[] = []
  vi.mocked(knowledgeAPI.knowledgeBase.list).mockImplementation(
    async ({ page = 1, keywords } = {}) => {
      if (keywords) return { kbs: [kb('filtered')], total: 1 }
      pages.push(page)
      if (page === 2 && !tried) {
        tried = true
        throw new Error('private service detail')
      }
      // Duplicates still leave a short menu. Tag sets now occupy visible rows.
      const rows = Array.from({ length: 20 }, () => kb('first'))
      if (page === 3)
        return {
          kbs: [kb('first'), kb('later'), kb('wrong', 'embedding@B')],
          total: 43,
        }
      return { kbs: rows, total: 43 }
    },
  )
  try {
    await open()
    await flush(25)
    expect(pages).toEqual([1, 2])
    expect(options()).toEqual(['first'])
    expect(document.body.textContent).not.toContain('private service detail')
    await click(
      [...document.querySelectorAll('button')].find(
        (el) => el.textContent === 'Retry',
      ),
    )
    await flush(25)
    await flush(25)
    expect(pages).toEqual([1, 2, 2, 3])
    expect(options()).toEqual(['first', 'later', 'wrong'])
    await click(option('later'))
    expect(selected).toEqual(['later'])
    expect(option('wrong')?.getAttribute('aria-disabled')).toBe('true')
    await search('filtered')
    expect(options()).toEqual(['filtered'])
    expect(container.textContent).toContain('later')
    const trigger = container.querySelector('button[aria-expanded]')
    await click(trigger)
    await click(trigger)
    await flush(25)
    expect(selected).toEqual(['later'])
    expect(container.textContent).toContain('later')
    expect(knowledgeAPI.knowledgeBase.get).not.toHaveBeenCalled()
    expect(knowledgeAPI.knowledgeBase.byIds).not.toHaveBeenCalled()
  } finally {
    globalThis.ResizeObserver = previousObserver
    height.mockRestore()
    scroll.mockRestore()
  }
})

it('resolves all saved names in one request and preserves the selection order', async () => {
  const fetch = vi.mocked(knowledgeAPI.knowledgeBase.byIds)
  fetch.mockResolvedValue([
    { ...kb('a'), name: 'First' },
    { ...kb('z'), name: 'Last' },
  ])
  await act(async () => root.render(<Probe ids={['z', 'a']} />))
  await flush(30)
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    ['a', 'z'],
    expect.any(AbortSignal),
  )
  expect(container.textContent).toMatch(/Last.*First/)
  expect(knowledgeAPI.knowledgeBase.get).not.toHaveBeenCalled()
  expect(knowledgeAPI.knowledgeBase.list).not.toHaveBeenCalled()
})

it('keeps inaccessible choices removable and retries without revealing ids or private errors', async () => {
  const fetch = vi.mocked(knowledgeAPI.knowledgeBase.byIds)
  fetch
    .mockRejectedValueOnce(new Error('sensitive failure'))
    .mockResolvedValue([{ ...kb('secret-id'), name: 'Project notes' }])
  await open(['secret-id'])
  await flush(30)
  expect(document.body.textContent).not.toContain('secret-id')
  expect(document.body.textContent).not.toContain('sensitive failure')
  expect(selected).toEqual(['secret-id'])
  expect(option('original')?.getAttribute('aria-disabled')).toBe('true')
  await click(
    [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes(i18n.t('common.retry')),
    ),
  )
  await flush(30)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(container.textContent).toContain('Project notes')
  expect(option('original')?.getAttribute('aria-disabled')).not.toBe('true')
  expect(selected).toEqual(['secret-id'])
})

it('cancels stale saved-name lookups when the selection is cleared', async () => {
  let signal: AbortSignal | undefined
  vi.mocked(knowledgeAPI.knowledgeBase.byIds).mockImplementationOnce(
    (_ids, s) => {
      signal = s
      return new Promise(() => {})
    },
  )
  await open(['gone'])
  expect(signal?.aborted).toBe(false)
  await click(
    [...document.querySelectorAll('button')].find(
      (b) =>
        b.textContent?.trim() ===
        i18n.t('knowledge.shared.knowledgeBaseSelector.clear'),
    ),
  )
  await flush(20)
  expect(selected).toEqual([])
  expect(signal?.aborted).toBe(true)
})

it('resolves equivalent saved UUIDs once and releases the result on account change', async () => {
  const fetch = vi.mocked(knowledgeAPI.knowledgeBase.byIds)
  const id = '0000000000000000000000000000000a'
  const saved = '00000000-0000-0000-0000-00000000000A'
  const user = useAuthStore.getState().user
  fetch
    .mockResolvedValueOnce([{ ...kb(id), name: 'Private notes' }])
    .mockRejectedValue(new Error('denied'))
  try {
    await act(async () => root.render(<Probe ids={[saved, id]} />))
    await flush(30)
    expect(fetch).toHaveBeenCalledExactlyOnceWith([id], expect.any(AbortSignal))
    expect(
      container.querySelectorAll('button[aria-label$=" Private notes"]'),
    ).toHaveLength(1)
    await act(async () => {
      useAuthStore.setState({
        user: { ...user, id: 'other-account' } as NonNullable<typeof user>,
      })
    })
    expect(container.textContent).not.toContain('Private notes')
    await flush(30)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(container.textContent).not.toContain('Private notes')
  } finally {
    await act(async () => {
      useAuthStore.setState({ user })
    })
  }
})
