import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { setProductLanguage } from '@/locales/i18n'
import { SearchDetailPage } from '../SearchDetailPage'

/**
 * `renders` counts the renders of the page itself: its settings hook is called
 * by every one of them and by nothing else. `summaries` is every summary card
 * that rendered, by its text.
 */
const page = vi.hoisted(() => {
  const config = {
    kb_ids: ['kb-1'],
    similarity_threshold: 0.2,
    vector_similarity_weight: 0.3,
    top_k: 8,
    summary: true,
    related_search: false,
    use_rerank: false,
    use_kg: false,
  }
  return {
    renders: 0,
    summaries: [] as string[],
    // Hook results stay the same objects across renders, as Query results do.
    detail: {
      searchApp: {
        id: 'search-1',
        tenant_id: 'tenant-1',
        name: 'Research desk',
        create_time: 0,
        update_time: 0,
        search_config: config,
      },
      isLoading: false,
      isError: false,
      refetch: () => undefined,
    },
    settings: {
      basicInfo: { name: 'Research desk', description: '', avatar: null },
      config,
      appliedConfig: config,
      updateBasicInfo: () => undefined,
      updateConfig: () => undefined,
      saveConfig: () => undefined,
      isSaving: false,
      isDirty: false,
    },
    workspace: {
      viewReference: () => undefined,
      viewArtifact: () => undefined,
    },
  }
})
vi.mock('@/hooks/use-search-request', async (original) => ({
  ...(await original<typeof import('@/hooks/use-search-request')>()),
  useFetchSearchAppDetail: () => page.detail,
}))
vi.mock('../hooks/useSearchSettings', () => ({
  useSearchSettings: () => {
    page.renders++
    return page.settings
  },
}))
vi.mock('@/components/chat/chat-workspace', async () => {
  const { ChatWorkspaceContext } =
    await import('@/components/chat/chat-workspace-context')
  return {
    ChatWorkspace: ({ children }: { children: ReactNode }) => (
      <ChatWorkspaceContext value={page.workspace}>
        {children}
      </ChatWorkspaceContext>
    ),
  }
})
vi.mock('../components/SearchSettingsSheet', () => ({ default: () => null }))
vi.mock('../mindmap/mindmap-drawer', () => ({ default: () => null }))
vi.mock('../components/search-summary-card', async () => {
  const { memo } = await import('react')
  return {
    default: memo(function Card({ summary }: { summary: string }) {
      page.summaries.push(summary)
      return <p data-summary>{summary}</p>
    }),
  }
})

/** The summary stream of each search, in order; the test sends its frames. */
let streams: ReturnType<typeof openStream>[]
function openStream() {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(value) {
      controller = value
    },
  })
  const send = (frame: unknown) =>
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`))
  return {
    body,
    chunk: (answer: string) =>
      send({ retcode: 0, data: { answer, reference: {} } }),
    finish: (answer: string) => {
      send({ retcode: 0, data: { answer, reference: {}, final: true } })
      send({ retcode: 0, data: true })
      controller.close()
    },
  }
}

/** Animation frames run when the test says so. */
let frames: (FrameRequestCallback | null)[]
/** Lets the stream's reader take what was sent, then runs one frame. */
const settle = () =>
  act(async () => {
    await new Promise<void>((resolve) => setImmediate(resolve))
    const waiting = frames
    frames = []
    waiting.forEach((callback) => callback?.(0))
    await new Promise<void>((resolve) => setImmediate(resolve))
  })

let root: Root
let host: HTMLDivElement
beforeEach(async () => {
  stubChatDOM()
  page.renders = 0
  page.summaries.length = 0
  streams = []
  frames = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    frames.push(callback),
  )
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames[id - 1] = null
  })
  vi.spyOn(knowledgeAPI.retrievalTest, 'test').mockResolvedValue({
    total: 1,
    chunks: [
      {
        chunk_id: 'chunk-1',
        doc_id: 'doc-1',
        kb_id: 'kb-1',
        docnm_kwd: 'Notes.pdf',
        text: 'Evidence',
        similarity: 1,
        term_similarity: 1,
        vector_similarity: 1,
      },
    ],
    doc_aggs: [{ doc_id: 'doc-1', doc_name: 'Notes.pdf', count: 1 }],
    labels: {},
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      const stream = openStream()
      streams.push(stream)
      return new Response(stream.body, {
        headers: { 'content-type': 'text/event-stream' },
      })
    }),
  )
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/search/search-1']}>
        <SearchDetailPage />
      </MemoryRouter>,
    ),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const input = () => host.querySelector('textarea')!
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(input(), text)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
const ask = async (question: string) => {
  await type(question)
  await act(async () => {
    input().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    )
  })
  await settle()
}
const button = (name: string) =>
  [...host.querySelectorAll('button')].find(
    (candidate) =>
      (candidate.getAttribute('aria-label') ?? candidate.textContent) === name,
  )!
const click = (name: string) => act(async () => button(name).click())
const rounds = () =>
  [...host.querySelectorAll('section[aria-busy]')].map((section) => ({
    busy: section.getAttribute('aria-busy') === 'true',
    open: section.querySelector('h3')!.parentElement!.ariaExpanded === 'true',
    question: section.querySelector('h3')!.textContent,
    status: section.querySelector('output')!.textContent,
    summary: section.querySelector('[data-summary]')?.textContent,
  }))

it('renders only the composer for a key press, and only the summary being written for a chunk', async () => {
  expect(host.querySelector('h1')?.textContent).toBe(
    'What would you like to find?',
  )
  const idle = page.renders
  await type('Hel')
  await type('Hello')
  expect(input().value).toBe('Hello')
  expect(page.renders).toBe(idle)

  // A start path fills in the question and hands the composer the focus.
  await act(async () =>
    host.querySelectorAll<HTMLButtonElement>('li button')[1].click(),
  )
  expect(input().value).toContain('system architecture')
  expect(document.activeElement).toBe(input())

  await ask('First question')
  // Sent: the draft is cleared, and the round is there with its composer.
  expect(input().value).toBe('')
  expect(rounds()).toEqual([
    {
      busy: true,
      open: true,
      question: 'First question',
      status: 'Writing summary',
      summary: '',
    },
  ])
  expect(button('Export current session').disabled).toBe(true)

  const streaming = page.renders
  page.summaries.length = 0
  await type('A draft written while the summary streams')
  expect(page.renders).toBe(streaming)
  expect(page.summaries).toEqual([])

  streams[0].chunk('Part')
  await settle()
  streams[0].chunk(' two')
  await settle()
  expect(rounds()[0].summary).toBe('Part two')
  // One render of the card per frame, and none of the page.
  expect(page.summaries).toEqual(['Part', 'Part two'])
  expect(page.renders).toBe(streaming)

  streams[0].finish('The whole summary.')
  await settle()
  expect(rounds()).toEqual([
    {
      busy: false,
      open: true,
      question: 'First question',
      status: 'Completed',
      summary: 'The whole summary.',
    },
  ])
  expect(button('Export current session').disabled).toBe(false)
  // The draft survived the stream.
  expect(input().value).toBe('A draft written while the summary streams')
})

it('opens a new round alone, keeps the reader’s choices while a summary streams, and renders no other round for a chunk', async () => {
  await ask('First question')
  streams[0].finish('First summary.')
  await settle()
  await ask('Second question')
  expect(rounds().map(({ open, busy }) => ({ open, busy }))).toEqual([
    { open: false, busy: false },
    { open: true, busy: true },
  ])
  expect(host.textContent).toContain('2 queries.')
  expect(button('Expand all').disabled).toBe(false)
  expect(button('Collapse all').disabled).toBe(false)

  await click('Expand all')
  expect(rounds().map((round) => round.open)).toEqual([true, true])
  expect(button('Expand all').disabled).toBe(true)

  const streaming = page.renders
  page.summaries.length = 0
  streams[1].chunk('Second part')
  await settle()
  // The first round is open too, and its card did not render.
  expect(page.summaries).toEqual(['Second part'])
  expect(page.renders).toBe(streaming)

  await click('Collapse all')
  expect(rounds().map((round) => round.open)).toEqual([false, false])
  expect(button('Collapse all').disabled).toBe(true)
  // The first of the two toggles of the first round: the icon button.
  await act(async () =>
    host
      .querySelector<HTMLButtonElement>('[aria-label="Expand round"]')!
      .click(),
  )
  expect(rounds().map((round) => round.open)).toEqual([true, false])

  // More of the summary, and its end, leave the choices as they are.
  streams[1].chunk(' and more')
  await settle()
  streams[1].finish('Second summary.')
  await settle()
  expect(rounds().map(({ open, status }) => ({ open, status }))).toEqual([
    { open: true, status: 'Completed' },
    { open: false, status: 'Completed' },
  ])

  // A third round opens alone again.
  await ask('Third question')
  expect(rounds().map((round) => round.open)).toEqual([false, false, true])

  // While it runs Enter sends nothing and keeps the draft. Stopping keeps the
  // text that had arrived, without waiting for a frame to draw it.
  await ask('Fourth question')
  expect(rounds()).toHaveLength(3)
  expect(input().value).toBe('Fourth question')
  streams[2].chunk('Kept')
  await act(async () => new Promise<void>((resolve) => setImmediate(resolve)))
  await click('Stop receiving')
  expect(rounds()[2]).toMatchObject({
    busy: false,
    status: 'Reception stopped',
    summary: 'Kept',
  })
  expect(input().value).toBe('Fourth question')
  await click('Clear this session')
  expect(rounds()).toEqual([])
  expect(host.querySelector('h1')?.textContent).toBe(
    'What would you like to find?',
  )
})
