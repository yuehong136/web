import { act, useLayoutEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  chooseOption,
  installFloatingDom,
} from '@/components/ui/__tests__/helpers/floating-dom'
import { setProductLanguage } from '@/locales/i18n'
import { knowledgeAPI } from '@/api/knowledge'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import { ChunkTagsPopover } from '../components/chunk-tags-popover'
import { ChunkToolbar } from '../components/chunk-toolbar'
import { ChunkListRow } from '../components/chunk-list-row'
import { ChunkPagination } from '../components/chunk-pagination'
import { useChunkListState } from '../hooks/use-chunk-list-state'
import type { ChunkData } from '../types'

let root: Root
let container: HTMLDivElement
let client: QueryClient
let calls: URL[]
let restoreDom: () => void
const rows = [
  {
    id: 'enabled',
    content: 'Enabled chunk',
    document_id: 'doc-1',
    available: true,
  },
  {
    id: 'disabled',
    content: 'Disabled chunk',
    document_id: 'doc-1',
    available: false,
  },
]
const chunk: ChunkData = {
  chunk_id: 'chunk-1',
  content_with_weight:
    '<strong>Searchable content</strong><br>Second paragraph',
  doc_id: 'doc-1',
  docnm_kwd: 'Document',
  important_kwd: ['retrieval'],
  question_kwd: [],
  img_id: '',
  available_int: 1,
  positions: [[1]],
  doc_type_kwd: 'text',
}
function Surface() {
  const list = useChunkListState()
  return (
    <>
      <ChunkToolbar
        textMode={list.textMode}
        onTextModeChange={list.setTextMode}
        searchKeyword={list.searchKeyword}
        onSearchKeywordChange={list.setSearchKeyword}
        filterStatus={list.filterStatus}
        onFilterStatusChange={list.setFilterStatus}
        total={list.total}
        isAllSelected={false}
        isPartialSelected={false}
        onSelectAll={() => {}}
      />
      <output aria-busy={list.loading || list.isRefreshing}>
        {list.filteredChunks.map((row) => row.content_with_weight).join('|')}
      </output>
      <button onClick={() => list.setPage(2)}>Next page</button>
    </>
  )
}
async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
// The search debounce, list reads and query notify batches land on later
// macrotasks with no bounded duration, so wait for the observable outcome instead
// of a fixed delay. The bound only detects hangs; keep it well above a render
// under parallel load.
async function waitForState(check: () => void) {
  await vi.waitFor(
    async () => {
      await flush()
      check()
    },
    { timeout: 4000 },
  )
}
// A new list key renders as fetching before its request is sent, so a matching
// latest request on an idle list means that request was answered and rendered.
async function waitForList(check: () => void = () => {}) {
  await waitForState(() => {
    check()
    expect(container.querySelector('output')?.getAttribute('aria-busy')).toBe(
      'false',
    )
  })
}
async function click(label: string) {
  const button = [...document.querySelectorAll('button')].find(
    (item) =>
      item.textContent?.trim() === label ||
      item.querySelector('span')?.textContent === label ||
      item.getAttribute('aria-label') === label,
  )
  expect(button, label).toBeTruthy()
  await act(async () => button!.click())
}
// The status filter is an always-visible radio group; options carry counts.
function statusOption(label: string) {
  const option = [
    ...document.querySelectorAll<HTMLButtonElement>(
      '[role="radiogroup"][aria-label="Status"] [role="radio"]',
    ),
  ].find((item) => item.textContent?.startsWith(label))
  expect(option, label).toBeTruthy()
  return option!
}
async function chooseStatus(label: string) {
  await act(async () => statusOption(label).click())
}
function activeFilter() {
  return document.querySelector(
    '[role="radiogroup"][aria-label="Status"] [aria-checked="true"]',
  )?.textContent
}
beforeEach(async () => {
  restoreDom = installFloatingDom()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input) => {
      const url = new URL(String(input))
      calls.push(url)
      const available = url.searchParams.get('available')
      const keyword = url.searchParams.get('keywords')?.toLowerCase()
      const chunks = rows.filter(
        (row) =>
          (available === null || row.available === (available === 'true')) &&
          (!keyword || row.content.toLowerCase().includes(keyword)),
      )
      return new Response(
        JSON.stringify({
          code: 0,
          data: {
            total: chunks.length,
            chunks,
            doc: {
              id: 'doc-1',
              dataset_id: 'kb-1',
              chunk_method: 'naive',
              chunk_count: rows.length,
              token_count: 4,
            },
          },
        }),
        { headers: { 'content-type': 'application/json' } },
      )
    }),
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter
          initialEntries={['/knowledge/kb-1/documents/doc-1/chunks']}
        >
          <Routes>
            <Route
              path="/knowledge/:id/documents/:docId/chunks"
              element={<Surface />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await waitForList()
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  vi.unstubAllGlobals()
  restoreDom()
})
it('defaults to All, preserves false for disabled, and resets pagination when filters change', async () => {
  expect(calls[0].pathname).toBe('/api/v1/datasets/kb-1/documents/doc-1/chunks')
  expect(calls[0].searchParams.has('available')).toBe(false)
  expect(container.querySelector('output')?.textContent).toBe(
    'Enabled chunk|Disabled chunk',
  )
  await waitForState(() => expect(activeFilter()).toContain('All'))
  // All counts the document's chunks; a filter shows its own match count.
  expect(activeFilter()).toBe('All2')
  await click('Next page')
  await waitForList(() =>
    expect(calls.at(-1)?.searchParams.get('page')).toBe('2'),
  )
  await chooseStatus('Enabled')
  await waitForList(() => {
    expect(calls.at(-1)?.searchParams.get('available')).toBe('true')
    expect(calls.at(-1)?.searchParams.get('page')).toBe('1')
  })
  expect(container.querySelector('output')?.textContent).toBe('Enabled chunk')
  expect(activeFilter()).toBe('Enabled1')
  await chooseStatus('Disabled')
  await waitForList(() =>
    expect(calls.at(-1)?.searchParams.get('available')).toBe('false'),
  )
  expect(container.querySelector('output')?.textContent).toBe('Disabled chunk')
  expect(activeFilter()).toBe('Disabled1')
  await chooseStatus('All')
  await waitForList(() =>
    expect(calls.at(-1)?.searchParams.has('available')).toBe(false),
  )
  expect(container.querySelector('output')?.textContent).toBe(
    'Enabled chunk|Disabled chunk',
  )
  expect(activeFilter()).toContain('All')
  expect(calls.every((url) => url.searchParams.get('available') !== '-1')).toBe(
    true,
  )
})

it('keeps search immediately reachable and starts searched results on the first page', async () => {
  const search = container.querySelector<HTMLInputElement>(
    'input[type="search"]',
  )
  expect(search).toBeTruthy()
  search!.focus()
  expect(document.activeElement).toBe(search)
  await click('Next page')
  await waitForList(() =>
    expect(calls.at(-1)?.searchParams.get('page')).toBe('2'),
  )

  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set?.call(search, 'Disabled')
    search!.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await waitForList(() =>
    expect(calls.at(-1)?.searchParams.get('keywords')).toBe('Disabled'),
  )

  expect(calls.at(-1)?.searchParams.get('page')).toBe('1')
  expect(container.querySelector('output')?.textContent).toBe('Disabled chunk')
  expect(container.querySelector('input[type="search"]')).toBe(search)
  expect(document.activeElement).toBe(search)
})

it('keeps chunk selection separate from bulk selection, status, edit, and delete actions', async () => {
  const onSelectChunk = vi.fn()
  const onCheckboxChange = vi.fn()
  const onToggleChunkStatus = vi.fn()
  const onEditChunk = vi.fn()
  const onDeleteChunk = vi.fn()
  await act(async () => {
    root.render(
      <ChunkListRow
        chunk={chunk}
        sliceNo={1}
        isActive={false}
        isSelected={false}
        textMode="ellipse"
        onSelectChunk={onSelectChunk}
        onCheckboxChange={onCheckboxChange}
        onToggleChunkStatus={onToggleChunkStatus}
        onEditChunk={onEditChunk}
        onDeleteChunk={onDeleteChunk}
        onPreviewImage={vi.fn()}
      />,
    )
  })

  const checkbox =
    container.querySelector<HTMLButtonElement>('[role="checkbox"]')
  expect(checkbox?.getAttribute('aria-label')).toBe('Select chunk #1')
  await act(async () => checkbox!.click())
  expect(onCheckboxChange).toHaveBeenCalledExactlyOnceWith(chunk.chunk_id, true)
  expect(onSelectChunk).not.toHaveBeenCalled()

  const status = container.querySelector<HTMLButtonElement>('[role="switch"]')
  expect(status?.getAttribute('aria-checked')).toBe('true')
  await act(async () => status!.click())
  expect(onToggleChunkStatus).toHaveBeenCalledExactlyOnceWith(chunk)
  expect(onSelectChunk).not.toHaveBeenCalled()

  await click('Edit chunk')
  expect(onEditChunk).toHaveBeenCalledExactlyOnceWith(chunk)
  await click('Delete chunk')
  expect(onDeleteChunk).toHaveBeenCalledExactlyOnceWith(chunk.chunk_id)
  expect(onSelectChunk).not.toHaveBeenCalled()
})

it('offers a keyboard-focusable content action and expands the active chunk independently of bulk selection', async () => {
  const onSelectChunk = vi.fn()
  function InteractiveChunk() {
    const [active, setActive] = useState(false)
    return (
      <ChunkListRow
        chunk={chunk}
        sliceNo={1}
        isActive={active}
        isSelected={false}
        textMode="ellipse"
        onSelectChunk={(selected) => {
          onSelectChunk(selected)
          setActive(true)
        }}
        onCheckboxChange={vi.fn()}
        onToggleChunkStatus={vi.fn()}
        onEditChunk={vi.fn()}
        onDeleteChunk={vi.fn()}
        onPreviewImage={vi.fn()}
      />
    )
  }
  await act(async () => root.render(<InteractiveChunk />))

  const content = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Inspect chunk #1"]',
  )
  expect(content).toBeTruthy()
  expect(content?.tabIndex).toBe(0)
  expect(content?.getAttribute('aria-expanded')).toBe('false')
  content!.focus()
  expect(document.activeElement).toBe(content)
  await act(async () => content!.click())

  expect(onSelectChunk).toHaveBeenCalledExactlyOnceWith(chunk)
  expect(content?.getAttribute('aria-pressed')).toBe('true')
  expect(content?.getAttribute('aria-expanded')).toBe('true')
  expect(
    container.querySelector('[role="checkbox"]')?.getAttribute('aria-checked'),
  ).toBe('false')
})

it('names keywords and questions outside their values, apart from the chunk text', async () => {
  const render = (terms: Partial<ChunkData>) =>
    act(async () =>
      root.render(
        <ChunkListRow
          chunk={{ ...chunk, ...terms }}
          sliceNo={1}
          isActive={false}
          isSelected={false}
          textMode="full"
          onSelectChunk={() => {}}
          onEditChunk={() => {}}
          onToggleChunkStatus={() => {}}
          onDeleteChunk={() => {}}
          onCheckboxChange={() => {}}
          onPreviewImage={() => {}}
        />,
      ),
    )
  const question = 'What does this paragraph say, and who is it for?'
  await render({ important_kwd: ['<p>', 'align'], question_kwd: [question] })

  const terms = container.querySelector('dl')!
  expect(terms.getAttribute('aria-label')).toBe('Keywords and questions')
  expect([...terms.querySelectorAll('dt')].map((n) => n.textContent)).toEqual([
    'Keywords',
    'Questions',
  ])
  expect(
    [...terms.querySelectorAll('dd')].map((n) =>
      [...n.querySelectorAll('li')].map((item) => item.textContent),
    ),
  ).toEqual([['<p>', 'align'], [question]])
  const text = container.querySelector('button[aria-label="Inspect chunk #1"]')
  expect(text?.textContent).not.toContain('align')
  expect(text?.contains(terms)).toBe(false)

  await render({ important_kwd: [], question_kwd: [question] })
  expect(
    [...container.querySelectorAll('dt')].map((n) => n.textContent),
  ).toEqual(['Questions'])

  await render({ important_kwd: [], question_kwd: [] })
  expect(container.querySelector('dl')).toBeNull()
})

function PaginationSurface() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  return (
    <>
      <ChunkPagination
        total={42}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
      <output>{`${page}/${pageSize}`}</output>
    </>
  )
}

it('respects pagination boundaries and returns to the first page after changing page size', async () => {
  await act(async () => root.render(<PaginationSurface />))
  const previous = () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="Previous"]')!
  const next = () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="Next"]')!
  expect(container.querySelector('output')?.textContent).toBe('1/20')
  expect(previous().disabled).toBe(true)
  await click('Previous')
  expect(container.querySelector('output')?.textContent).toBe('1/20')

  await click('Next')
  expect(container.querySelector('output')?.textContent).toBe('2/20')
  await click('Next')
  expect(container.querySelector('output')?.textContent).toBe('3/20')
  expect(next().disabled).toBe(true)
  await click('Next')
  expect(container.querySelector('output')?.textContent).toBe('3/20')
  await click('Previous')
  expect(container.querySelector('output')?.textContent).toBe('2/20')

  const pageSize = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Chunks per page"]',
  )
  expect(pageSize).toBeTruthy()
  await chooseOption(pageSize!, '50')
  expect(container.querySelector('output')?.textContent).toBe('1/50')
  expect(previous().disabled).toBe(true)
  expect(next().disabled).toBe(true)
  expect(
    container.querySelector('button[aria-label="Chunks per page"]')
      ?.textContent,
  ).toBe('50')
})

it('isolates the actual tag popover and cache from late responses after knowledge-base changes', async () => {
  let release!: (tags: Array<{ value: string; count: number }>) => void
  const pending = new Promise<Array<{ value: string; count: number }>>(
    (resolve) => {
      release = resolve
    },
  )
  const aggregate = vi
    .spyOn(knowledgeAPI.tag, 'aggregate')
    .mockImplementation(async (ids) =>
      ids[0] === 'kb-a' ? pending : [{ value: 'B-only', count: 0 }],
    )
  let setIds!: (ids: string[]) => void
  function TagsSurface() {
    const [ids, update] = useState(['kb-a'])
    useLayoutEffect(() => {
      setIds = update
    }, [])
    return <ChunkTagsPopover knowledgeIds={ids} />
  }
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <TagsSurface />
      </QueryClientProvider>,
    ),
  )
  expect(aggregate).not.toHaveBeenCalled()
  await click('Dataset tags')
  await waitForState(() => expect(aggregate).toHaveBeenCalledWith(['kb-a']))
  await act(async () => setIds(['kb-b']))
  await waitForState(() =>
    expect(document.body.textContent).toContain('B-only'),
  )
  expect(document.querySelector('li')?.textContent).toBe('B-only0')
  await act(async () => release([{ value: 'A-secret', count: 3 }]))
  await waitForState(() =>
    expect(client.getQueryData(knowledgeKeys.tags(['kb-a']))).toEqual([
      { value: 'A-secret', count: 3 },
    ]),
  )
  expect(document.body.textContent).not.toContain('A-secret')
  expect(client.getQueryData(knowledgeKeys.tags(['kb-b']))).toEqual([
    { value: 'B-only', count: 0 },
  ])
  expect(knowledgeKeys.tags(['b', 'a', 'a'])).toEqual(
    knowledgeKeys.tags(['a', 'b']),
  )
  await act(async () => setIds([]))
  expect(document.body.textContent).not.toContain('B-only')
  aggregate.mockRestore()
})
