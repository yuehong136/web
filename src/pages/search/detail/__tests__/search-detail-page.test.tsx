import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import { knowledgeAPI } from '@/api/knowledge'
import { searchAPI } from '@/api/search'
import { useAuthStore } from '@/stores/auth'
import { searchDetailData } from '../../search-route-data'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import type { MessagePartsProps } from '@/components/chat/message-parts'
import { setProductLanguage } from '@/locales/i18n'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { SearchTurnList } from '../components/search-turns'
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
    fetchDetail: vi.fn(),
    scopeKey: '',
    libraries: [
      { id: 'kb-1', name: 'Research library' },
      { id: 'kb-2', name: 'Draft library' },
    ],
    summaries: [] as string[],
    otherApp: null as object | null,
    // Hook results stay the same objects across renders, as Query results do.
    detail: {
      searchApp: {
        id: 'search-1',
        tenant_id: 'tenant-1',
        created_by: 'tenant-1',
        name: 'Research desk',
        create_time: 0,
        update_time: 0,
        search_config: config,
      },
      isCurrent: true,
      isLoading: false,
      isError: false,
      error: null as Error | null,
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
      viewReference: vi.fn(),
      viewArtifact: () => undefined,
    },
  }
})
vi.mock('@/hooks/use-search-request', async (original) => {
  const { useParams } = await import('react-router-dom')
  return {
    ...(await original<typeof import('@/hooks/use-search-request')>()),
    useFetchSearchAppDetail: () => {
      page.fetchDetail()
      const other = useParams().id === 'search-2'
      return other && page.otherApp
        ? { ...page.detail, searchApp: page.otherApp }
        : page.detail
    },
  }
})
vi.mock('@/hooks/use-knowledge-by-id', () => ({
  useKnowledgeBasesById: () => ({ knowledgeBases: page.libraries }),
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
    ChatWorkspace: ({
      children,
      scopeKey,
    }: {
      children: ReactNode
      scopeKey: string
    }) => {
      page.scopeKey = scopeKey
      return (
        <ChatWorkspaceContext value={page.workspace}>
          {children}
        </ChatWorkspaceContext>
      )
    },
  }
})
vi.mock('../components/SearchSettingsSheet', () => ({ default: () => null }))
vi.mock('../mindmap/mindmap-drawer', () => ({ default: () => null }))
vi.mock('../components/search-summary-card', async () => {
  const { memo } = await import('react')
  return {
    default: memo(function Card({
      summary,
      messageId,
      references,
      onViewDetail,
    }: {
      summary: string
      messageId: string
      references: ReferenceChunk[]
      onViewDetail: MessagePartsProps['onViewReference']
    }) {
      const [chunk] = references
      page.summaries.push(summary)
      return (
        <>
          <p data-summary>{summary}</p>
          <button
            type="button"
            onClick={() =>
              onViewDetail(chunk, references, {
                messageId,
                cited: [chunk],
                view: 'chunks',
              })
            }
          >
            All evidence
          </button>
        </>
      )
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
    interrupt: () => controller.close(),
    chunk: (answer: string) =>
      send({ retcode: 0, data: { answer, reference: {} } }),
    finish: (answer: string, reference: object = {}) => {
      send({ retcode: 0, data: { answer, reference, final: true } })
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

const owner = {
  id: 'tenant-1',
  tenant_id: 'tenant-1',
  username: 'Owner',
  email: 'owner@example.invalid',
  is_active: true,
  created_at: '',
  updated_at: '',
}
let client: QueryClient
let root: Root
let host: HTMLDivElement
// The page fetches the rounds' view once it has settled.
beforeAll(() => SearchTurnList.preload())
beforeEach(async () => {
  stubChatDOM()
  client = new QueryClient()
  useAuthStore.getState().setUser(owner)
  page.detail.searchApp.created_by = owner.id
  page.detail.searchApp.tenant_id = owner.tenant_id
  page.otherApp = { ...page.detail.searchApp, id: 'search-2', name: 'Other' }
  page.fetchDetail.mockClear()
  page.renders = 0
  page.detail.isLoading = false
  page.detail.isError = false
  page.detail.error = null
  page.settings.appliedConfig = page.detail.searchApp.search_config
  page.settings.config = page.settings.appliedConfig
  page.settings.isDirty = false
  page.workspace.viewReference.mockClear()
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
})
const renderPage = (entry = '/search/search-1') =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[entry]}>
          <Link to="/search/search-2">Other app</Link>
          <Link to="/search/search-1">Back to the first app</Link>
          <Link to="/elsewhere">Elsewhere</Link>
          <Routes>
            <Route path="/search/:id" element={<SearchDetailPage />} />
            <Route path="/elsewhere" element={<p>Another page</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
const follow = (link: string) =>
  act(async () =>
    [...host.querySelectorAll('a')]
      .find((anchor) => anchor.textContent === link)!
      .click(),
  )
/** What the browser would do with a reload or a closed tab now. */
const asksBeforeClosing = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  useAuthStore.getState().setUser(null)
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
const button = (name: string, scope: ParentNode = host) =>
  [...scope.querySelectorAll('button')].find(
    (candidate) =>
      (candidate.getAttribute('aria-label') ?? candidate.textContent) === name,
  )!
const click = (name: string) => act(async () => button(name).click())
async function openShareDialog() {
  await act(async () => {
    button('Share app details').click()
    await vi.dynamicImportSettled()
  })
  const dialog = document.querySelector('[role="dialog"]')
  expect(dialog).not.toBeNull()
  return dialog!
}
// A mutation notification is scheduled separately from a summary's animation frame.
async function shareAction(dialog: Element, label: string, status: string) {
  await act(async () => button(label, dialog).click())
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe(status)
  })
}
const rounds = () =>
  [...host.querySelectorAll('section[aria-busy]')].map((section) => ({
    busy: section.getAttribute('aria-busy') === 'true',
    open: section.querySelector('h3 button')!.ariaExpanded === 'true',
    question: section.querySelector('h3')!.textContent,
    status: section.querySelector('output')!.textContent,
    summary: section.querySelector('[data-summary]')?.textContent,
  }))

const cited = {
  id: 'chunk-9',
  document_id: 'doc-9',
  dataset_id: 'kb-1',
  document_name: 'Minutes.pdf',
  content: 'Decided in May',
}

it('opens the evidence tab requested by the summary with its original turn, its citations and every passage of the round', async () => {
  await renderPage()
  await ask('Find my notes')
  streams[0].finish('Answer [ID:0]', { chunks: [cited] })
  await settle()
  await click('All evidence')
  expect(page.workspace.viewReference).toHaveBeenCalledTimes(1)
  const [chunk, references, messageId, options] =
    page.workspace.viewReference.mock.calls[0]
  expect(messageId).toEqual(expect.any(String))
  expect(chunk).toMatchObject(cited)
  // The answer's sources first, then what only the search returned.
  expect(references.map(({ id }: ReferenceChunk) => id)).toEqual([
    'chunk-9',
    'chunk-1',
  ])
  expect(references[0]).toBe(chunk)
  expect(options).toEqual({ messageId, cited: [chunk], view: 'chunks' })
})

it('finds the rounds, their choices and the unsent question again after leaving the page', async () => {
  const stored = vi.spyOn(Storage.prototype, 'setItem')
  await renderPage()
  expect(asksBeforeClosing()).toBe(false)
  await ask('First question')
  expect(asksBeforeClosing()).toBe(true)
  streams[0].finish('First answer')
  await settle()
  await ask('Second question')
  streams[1].finish('Second answer')
  await settle()
  await click('Expand all')
  await type('An unsent question')

  await follow('Elsewhere')
  expect(host.textContent).toContain('Another page')
  // The rounds are still only in this tab, whichever page is open.
  expect(asksBeforeClosing()).toBe(true)

  await follow('Back to the first app')
  expect(
    rounds().map(({ question, summary, open }) => ({
      question,
      summary,
      open,
    })),
  ).toEqual([
    { question: 'First question', summary: 'First answer', open: true },
    { question: 'Second question', summary: 'Second answer', open: true },
  ])
  expect(input().value).toBe('An unsent question')
  expect(streams).toHaveLength(2)

  // Another app has its own session, and this one is not lost to it.
  await follow('Other app')
  expect(rounds()).toEqual([])
  expect(input().value).toBe('')
  await follow('Back to the first app')
  expect(rounds()).toHaveLength(2)
  expect(input().value).toBe('An unsent question')

  expect(JSON.stringify(stored.mock.calls)).not.toMatch(/question|answer/)
})

it('goes on receiving an answer while the reader is away, and can still stop it', async () => {
  await renderPage()
  await ask('A question')
  streams[0].chunk('Half')
  await settle()
  await follow('Elsewhere')
  streams[0].chunk(' and more')
  await settle()
  await follow('Back to the first app')
  expect(rounds()[0]).toMatchObject({
    busy: true,
    status: 'Writing summary',
    summary: 'Half and more',
  })
  await follow('Elsewhere')
  streams[0].finish('The whole answer.')
  await settle()
  await follow('Back to the first app')
  expect(rounds()[0]).toMatchObject({
    busy: false,
    status: 'Completed',
    summary: 'The whole answer.',
  })

  await ask('Another question')
  await follow('Elsewhere')
  await follow('Back to the first app')
  await click('Stop receiving')
  expect(rounds()[1]).toMatchObject({
    busy: false,
    status: 'Reception stopped',
  })
})

it.each([
  ['signing out', () => useAuthStore.getState().clearSession()],
  [
    'another person signing in',
    () => useAuthStore.getState().setUser({ ...owner, id: 'member' }),
  ],
  [
    'a change of tenant',
    () => useAuthStore.getState().setUser({ ...owner, tenant_id: 'tenant-2' }),
  ],
])(
  'keeps nothing after %s while the page is not open, not even for the same person afterwards',
  async (_name, change) => {
    await renderPage()
    await ask('A private question')
    streams[0].chunk('A private')
    await settle()
    await type('A private draft')
    const { signal } = vi.mocked(fetch).mock.calls[0][1]!
    await follow('Elsewhere')
    expect(signal!.aborted).toBe(false)
    await act(async () => change())
    expect(signal!.aborted).toBe(true)
    expect(asksBeforeClosing()).toBe(false)
    await act(async () => useAuthStore.getState().setUser(owner))
    await follow('Back to the first app')
    expect(rounds()).toEqual([])
    expect(input().value).toBe('')
  },
)

it('renders only the composer for a key press, and only the summary being written for a chunk', async () => {
  await renderPage()
  expect(host.querySelector('h2')?.textContent).toBe(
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
  expect(input().value).toMatch(/^Hello\nFind the original passages/)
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
  await renderPage()
  await ask('First question')
  streams[0].finish(
    '<think>Private reasoning</think>First summary. [ID:0] ##1$$',
  )
  await settle()
  await ask('Second question')
  expect(host.textContent).toContain('First summary.')
  expect(host.textContent).not.toMatch(/Private reasoning|\[ID:0\]|##1\$\$/)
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
  const previousScope = page.scopeKey
  await click('Clear this session')
  expect(rounds()).toHaveLength(3)
  const confirm = [
    ...document.querySelectorAll<HTMLButtonElement>(
      '[role="alertdialog"] button',
    ),
  ].find((item) => item.textContent === 'Clear this session')!
  await act(async () => confirm.click())
  expect(rounds()).toEqual([])
  expect(input().value).toBe('Fourth question')
  expect(page.scopeKey).not.toBe(previousScope)
  expect(host.querySelector('h2')?.textContent).toBe(
    'What would you like to find?',
  )
})

it('uses the saved scope for both visible context and retrieval until changes are saved', async () => {
  await renderPage()
  page.settings.config = { ...page.settings.appliedConfig, kb_ids: ['kb-2'] }
  page.settings.isDirty = true
  await renderPage()
  expect(host.textContent).toContain('Research library')
  expect(host.textContent).not.toContain('Draft library')
  expect(host.textContent).toContain('This search uses saved settings')
  await ask('Where?')
  expect(
    vi.mocked(knowledgeAPI.retrievalTest.test).mock.calls[0][0].kb_ids,
  ).toEqual(['kb-1'])
  const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)
  expect(body.kb_ids).toEqual(['kb-1'])
  streams[0].finish('Here.')
  await settle()
  page.settings.appliedConfig = page.settings.config
  page.settings.isDirty = false
  await renderPage()
  expect(host.querySelector('section[aria-busy]')?.textContent).toContain(
    'Research library',
  )
  expect(host.querySelector('footer')?.textContent).toContain('Draft library')
})

it('lets readers draft without a saved scope and starts another app with an empty draft', async () => {
  await renderPage()
  page.settings.appliedConfig = { ...page.settings.config, kb_ids: [] }
  await renderPage()
  await ask('Unsent question')
  expect(input().value).toBe('Unsent question')
  expect(button('Enter to search').disabled).toBe(true)
  expect(streams).toHaveLength(0)
  expect(knowledgeAPI.retrievalTest.test).not.toHaveBeenCalled()
  await follow('Other app')
  expect(input().value).toBe('')
})

it('preserves an interrupted answer and adds its question to a pending draft without sending it', async () => {
  await renderPage()
  await ask('Original question')
  streams[0].chunk('Partial answer')
  streams[0].interrupt()
  await settle()
  expect(rounds()[0]).toMatchObject({
    status: 'Result unconfirmed',
    summary: 'Partial answer',
  })
  await type('A different question')
  await click('Revise question')
  expect(input().value).toBe('A different question\nOriginal question')
  expect(document.activeElement).toBe(input())
  await click('Revise question')
  expect(input().value).toBe('A different question\nOriginal question')
  expect(streams).toHaveLength(1)
})

it('keeps the draft focused if the reader resumes typing while the share UI loads', async () => {
  const create = vi.spyOn(searchAPI, 'createShare')
  await renderPage()
  await type('Research outline')
  const trigger = button('Share app details')
  expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
  await act(async () => {
    trigger.click()
    input().focus()
    await vi.dynamicImportSettled()
  })
  expect(trigger.hasAttribute('aria-busy')).toBe(false)
  expect(document.activeElement).toBe(input())
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(input().value).toBe('Research outline')
  expect(create).not.toHaveBeenCalled()
})

it('retains drafts and active rounds across refetches and shares only the issued detail link', async () => {
  const create = vi
    .spyOn(searchAPI, 'createShare')
    .mockResolvedValue('issued-detail')
  const revoke = vi.spyOn(searchAPI, 'revokeShare').mockResolvedValue(undefined)
  await renderPage()
  await ask('A question')
  streams[0].chunk('Partial answer')
  await settle()
  await type('Unsent')
  const draft = input()
  page.detail.isLoading = true
  await renderPage()
  expect(input()).toBe(draft)
  expect(input().value).toBe('Unsent')
  expect(rounds()[0]).toMatchObject({ busy: true, summary: 'Partial answer' })
  streams[0].finish('Final answer')
  await settle()
  page.detail.isLoading = false
  await renderPage()
  expect(rounds()[0]).toMatchObject({
    status: 'Completed',
    summary: 'Final answer',
  })
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const dialog = await openShareDialog()
  expect(dialog.textContent).toContain('Research desk')
  expect(dialog.textContent).not.toMatch(/Unsent|A question|Final answer/)
  expect(dialog.querySelector('a[target="_blank"]')).toBeNull()
  expect(create).not.toHaveBeenCalled()
  expect(writeText).not.toHaveBeenCalled()
  await shareAction(
    dialog,
    'Create link',
    'Link ready. Copy it before closing.',
  )
  expect(create).toHaveBeenCalledExactlyOnceWith('search-1')
  expect(writeText).not.toHaveBeenCalled()
  await shareAction(
    dialog,
    'Copy link',
    'App link copied without your session.',
  )
  expect(writeText).toHaveBeenCalledExactlyOnceWith(
    window.location.origin +
      '/search/share#shared_id=search-1&auth=issued-detail',
  )
  const open = dialog.querySelector<HTMLAnchorElement>('a[target="_blank"]')!
  expect(open.getAttribute('aria-label')).toBe('Open in a new tab')
  expect(open.relList.contains('noopener')).toBe(true)
  expect(open.relList.contains('noreferrer')).toBe(true)
  expect(open.href).toBe(writeText.mock.calls[0][0])
  expect(open.search).toBe('')
  await shareAction(dialog, 'Revoke link', 'Link revoked.')
  expect(dialog.querySelector('a[target="_blank"]')).toBeNull()
  expect(revoke).toHaveBeenCalledExactlyOnceWith('search-1')
  expect(button('Copy link', dialog)).toBeUndefined()
  expect(input()).toBe(draft)
  expect(input().value).toBe('Unsent')
  expect(rounds()[0].summary).toBe('Final answer')
  expect(streams).toHaveLength(1)
})

it.each([
  ['a network outage', 0, 'NETWORK_ERROR', 'private transport failure'],
  // The service gives it the code of a missing app, and HTTP 200.
  ['a breakdown of the service', 200, '102', 'Internal server error'],
])(
  'keeps unsent work on %s and releases the session if access is revoked',
  async (_what, status, code, message) => {
    await renderPage()
    await ask('Original question')
    streams[0].finish('Published answer')
    await settle()
    await type('Unsent')
    page.detail.isError = true
    page.detail.error = new APIError(status, code, message)
    await renderPage()
    expect(input().value).toBe('Unsent')
    expect(rounds()[0].summary).toBe('Published answer')
    page.detail.error = new APIError(403, 'FORBIDDEN', 'private access details')
    await renderPage()
    expect(host.querySelector('textarea')).toBeNull()
    expect(host.textContent).toContain(
      'You do not have permission to access this resource.',
    )
    expect(host.textContent).not.toMatch(
      /Published answer|private access details|Research desk/,
    )
    page.detail.isError = false
    page.detail.error = null
    await renderPage()
    expect(input().value).toBe('')
    expect(rounds()).toEqual([])
  },
)

it.each([
  [102, "Can't find this Search App!"],
  [103, 'Has no permission for this operation.'],
])(
  'releases the session when the service answers %i: %s',
  async (code, message) => {
    await renderPage()
    await type('Unsent')
    page.detail.isError = true
    page.detail.error = new APIError(200, String(code), message)
    await renderPage()
    expect(input()).toBeNull()
    page.detail.isError = false
    page.detail.error = null
    await renderPage()
    expect(input().value).toBe('')
  },
)

it.each([
  '?auth=test-entry#hidden',
  '?shared_id=search-1',
  '?auth=&shared_id=search-1',
])(
  'rejects legacy credentials %s before prefetch or private rendering even for the owner',
  async (suffix) => {
    const entry = '/search/search-1' + suffix
    const query = vi.spyOn(client, 'query')
    searchDetailData({
      params: { id: 'search-1' },
      url: new URL(entry, window.location.origin),
      queryClient: client,
    })
    await renderPage(entry)
    expect(host.textContent).toContain('Shared details unavailable')
    expect(host.textContent).not.toMatch(
      /Research desk|Research library|test-entry/,
    )
    expect(query).not.toHaveBeenCalled()
    expect(page.fetchDetail).not.toHaveBeenCalled()
    expect(page.renders).toBe(0)
    expect(input()).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  },
)

it('keeps authorized private reading separate from issuing a link as the personal owner', async () => {
  const create = vi.spyOn(searchAPI, 'createShare')
  page.detail.searchApp.created_by = 'peer'
  await renderPage()
  expect(input()).not.toBeNull()
  expect(button('Share app details')).toBeUndefined()
  page.detail.searchApp.created_by = owner.id
  page.detail.searchApp.tenant_id = 'another-tenant'
  await renderPage()
  expect(button('Share app details')).toBeUndefined()
  page.detail.searchApp.tenant_id = owner.tenant_id
  await renderPage()
  await openShareDialog()
  await act(async () =>
    useAuthStore.getState().setUser({ ...owner, id: 'member' }),
  )
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(button('Share app details')).toBeUndefined()
  expect(create).not.toHaveBeenCalled()
})

it('does not offer a private URL when the server denies issuing a detail link', async () => {
  const create = vi
    .spyOn(searchAPI, 'createShare')
    .mockRejectedValue(new APIError(403, 'FORBIDDEN', 'private access details'))
  await renderPage()
  await type('Keep my draft')
  const dialog = await openShareDialog()
  await shareAction(
    dialog,
    'Create link',
    'Could not confirm the change. Try again.',
  )
  expect(create).toHaveBeenCalledExactlyOnceWith('search-1')
  expect(dialog.textContent).not.toContain('private access details')
  expect(button('Copy link', dialog)).toBeUndefined()
  expect(input().value).toBe('Keep my draft')
  expect(streams).toHaveLength(0)
  page.detail.isError = true
  page.detail.error = new APIError(403, 'FORBIDDEN', 'no access')
  await renderPage()
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(input()).toBeNull()
})

it('submits multiline first and follow-up questions once, leaving a pending draft untouched', async () => {
  await renderPage()
  const question = 'Compare the notes\n\n  What changed?'
  const followUp = 'Find source A\nand source B'
  const enter = async (options: KeyboardEventInit = {}) => {
    await act(async () => {
      input().dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
          ...options,
        }),
      )
    })
    await settle()
  }
  expect(input().rows).toBe(2)
  await type('  ' + question + '  ')
  await enter({ shiftKey: true })
  await enter({ isComposing: true })
  await enter({ keyCode: 229 })
  expect(knowledgeAPI.retrievalTest.test).not.toHaveBeenCalled()
  expect(streams).toHaveLength(0)
  await enter()
  expect(input().value).toBe('')
  expect(input().rows).toBe(1)
  await type(followUp)
  await enter()
  expect(input().value).toBe(followUp)
  expect(streams).toHaveLength(1)
  streams[0].finish('First answer')
  await settle()
  await enter()
  expect(streams).toHaveLength(2)
  expect(input().value).toBe('')
  expect(
    vi
      .mocked(knowledgeAPI.retrievalTest.test)
      .mock.calls.map(([query]) => query.question),
  ).toEqual([question, followUp])
  expect(
    vi
      .mocked(fetch)
      .mock.calls.map(
        ([, request]) => JSON.parse(request!.body as string).question,
      ),
  ).toEqual([question, followUp])
  streams[1].finish('Follow-up answer')
  await settle()
  expect(rounds().map((round) => round.question)).toEqual([question, followUp])
})

it('checks all sources for each new question while retaining the previous round’s selection', async () => {
  const docs = [
    { doc_id: 'doc-1', doc_name: 'First.pdf', count: 1 },
    { doc_id: 'doc-2', doc_name: 'Second.pdf', count: 1 },
  ]
  const retrieval = vi.mocked(knowledgeAPI.retrievalTest.test)
  const result = { total: 2, chunks: [], doc_aggs: docs, labels: {} }
  retrieval.mockResolvedValue(result)
  await renderPage()
  await ask('First question')
  streams[0].finish('First summary')
  await settle()
  const passages = async (i: number) => {
    const turn = host.querySelectorAll('section[aria-busy]')[i]
    await act(async () =>
      turn.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1].click(),
    )
    await settle()
  }
  await passages(0)
  const checks = (i: number) => {
    const turn = host.querySelectorAll('section[aria-busy]')[i]
    return [...turn.querySelectorAll<HTMLElement>('fieldset [role="checkbox"]')]
  }
  const selected = (i: number) =>
    checks(i).map((box) => box.getAttribute('aria-checked'))
  expect(selected(0)).toEqual(['true', 'true'])
  await act(async () => checks(0)[0].click())
  await settle()
  expect(retrieval.mock.calls.at(-1)?.[0].doc_ids).toEqual(['doc-2'])
  expect(selected(0)).toEqual(['false', 'true'])
  retrieval.mockResolvedValue({
    ...result,
    total: 1,
    doc_aggs: [{ doc_id: 'doc-new', doc_name: 'New.pdf', count: 1 }],
  })
  await ask('New question')
  expect(retrieval.mock.calls.at(-1)?.[0].doc_ids).toBeNull()
  streams[1].finish('Second summary')
  await settle()
  await passages(1)
  expect(selected(1)).toEqual(['true'])
  await click('Expand all')
  expect(selected(0)).toEqual(['false', 'true'])
  expect(selected(1)).toEqual(['true'])
})

it('clears only the question being drafted, keeping the current search and focus', async () => {
  await renderPage()
  const clear = () => button('Clear', input().closest('.search-composer')!)
  expect(clear()).toBeUndefined()
  await type('first line\nsecond line')
  await act(async () => clear().click())
  expect(clear()).toBeUndefined()
  expect(input().value).toBe('')
  expect(document.activeElement).toBe(input())
  expect(streams).toHaveLength(0)
  await ask('Keep this question')
  await type('a different draft')
  await act(async () => clear().click())
  expect(input().value).toBe('')
  expect(document.activeElement).toBe(input())
  expect(clear()).toBeUndefined()
  expect(rounds()[0]).toMatchObject({
    question: 'Keep this question',
    busy: true,
  })
  streams[0].finish('The expected answer')
  await settle()
  expect(rounds()[0]).toMatchObject({
    summary: 'The expected answer',
    busy: false,
  })
  expect(streams).toHaveLength(1)
})
