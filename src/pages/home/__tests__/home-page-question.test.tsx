import { act, useContext, type Ref } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { conversationAPI } from '@/api/conversation'
import { Textarea } from '@/components/ui/textarea'
import { setProductLanguage } from '@/locales/i18n'
import {
  DocumentScopeContext,
  type DocumentScope,
} from '@/lib/chat/document-scope'
import { depthStorageKey } from '@/lib/chat/retrieval-depth'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import { createHomeRouter, HomeApp } from './home-router'
import { currentHomeSession, resetHomeSession } from '../session/home-session'
import { openAnswers, person, settled } from '../session/__tests__/home-visit'
import { streamMCPAgentChat } from '../utils/mcp-agent-stream'

// A question asked in the command palette, on Home or on another page.

interface Section {
  inputValue: string
  onInputChange: (value: string) => void
  onSend: () => void
  onQueue: (text: string) => void
}
let section: Section
let view: 'welcome' | 'conversation'
let documents: DocumentScope | null
const models = vi.hoisted(() => ({
  starting: undefined as string | null | undefined,
}))

vi.mock('../utils/mcp-agent-stream', () => ({ streamMCPAgentChat: vi.fn() }))
vi.mock('@/lib/idle', () => ({ whenSettled: () => () => undefined }))
vi.mock('../hooks/use-starting-model', () => ({
  useStartingModel: () => models.starting,
}))
vi.mock('../components/WelcomeSection', () => ({
  WelcomeSection: ({
    composerRef,
    ...props
  }: Section & { composerRef: Ref<HTMLDivElement> }) => {
    section = props
    documents = useContext(DocumentScopeContext)
    view = 'welcome'
    return (
      <div ref={composerRef} data-home-composer>
        <Textarea />
      </div>
    )
  },
}))
vi.mock('../components/ChatSection', () => ({
  ChatSection: (props: Section) => {
    section = props
    documents = useContext(DocumentScopeContext)
    view = 'conversation'
    return null
  },
}))

let answers: ReturnType<typeof openAnswers>
let host: HTMLDivElement
let root: Root
let router: ReturnType<typeof createHomeRouter>
/** What the visit to Home brings along, as the palette navigates there. */
let visit: { question: number } | undefined
const isHome = () => router.state.location.pathname.startsWith('/home')
const open = (path = '/home') =>
  settled(() => router.navigate(path, { state: visit }))
const leave = () => settled(() => router.navigate('/knowledge'))
const type = (text: string) => settled(() => section.onInputChange(text))
const send = () => settled(() => section.onSend())
const ask = (text: string, identity = 'a:tenant-a') =>
  settled(() => {
    const id = (visit?.question ?? 0) + 1
    visit = { question: id }
    useHomeStore.getState().askQuestion({ id, text, identity })
    if (isHome())
      void router.navigate(router.state.location.pathname, { state: visit })
  })
const questions = () => answers.map(({ question }) => question)
const app = { id: 'app', name: 'App' } as DialogApp

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.mocked(streamMCPAgentChat).mockReset()
  answers = openAnswers(streamMCPAgentChat)
  models.starting = undefined
  visit = undefined
  useHomeStore.getState().reset()
  useHomeStore.getState().setSelectedModelId('model-a')
  useAuthStore.setState({ user: person('a'), token: 'token-a' })
  resetHomeSession()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  router = createHomeRouter('/knowledge')
  await settled(() => root.render(<HomeApp router={router} />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  resetHomeSession()
  host.remove()
  useAuthStore.setState({ user: null, token: null })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('is sent once on arrival, as a new conversation', async () => {
  await ask('What is new?')
  await open()
  // The first question also waits for the conversation view to be fetched.
  await vi.waitFor(() =>
    settled(() => expect(questions()).toEqual(['What is new?'])),
  )
  expect(view).toBe('conversation')
  expect(section.inputValue).toBe('')
  expect(useHomeStore.getState().question).toBeNull()

  await answers[0].complete()
  await leave()
  await settled(() => router.navigate(-1))
  expect(questions()).toEqual(['What is new?'])
})

it('sets the shown conversation aside instead of joining it', async () => {
  await open()
  await type('one')
  await send()
  await answers[0].complete()
  await ask('two')
  expect(questions()).toEqual(['one', 'two'])
  expect(answers[1].history).toEqual([])
  expect(
    currentHomeSession()
      .state.getState()
      .threads.map(({ title }) => title),
  ).toEqual(['one'])
})

it('leaves the open conversation of an app and asks that app', async () => {
  const create = vi
    .spyOn(conversationAPI, 'createConversation')
    .mockReturnValue(new Promise(() => undefined))
  vi.spyOn(conversationAPI, 'getConversationDetail').mockReturnValue(
    new Promise(() => undefined),
  )
  useHomeStore.getState().selectApp(app)
  await open('/home/app/saved')
  await ask('two')
  expect(router.state.location.pathname).toBe('/home')
  expect(create).toHaveBeenCalledExactlyOnceWith('app', expect.anything())
})

it('only joins what is being written while an answer runs', async () => {
  await open()
  await type('one')
  await send()
  await type('half a thought')
  await ask('two')
  expect(questions()).toEqual(['one'])
  expect(answers[0].signal.aborted).toBe(false)
  expect(view).toBe('conversation')
  expect(section.inputValue).toBe('half a thought\n\ntwo')

  await answers[0].complete()
  expect(questions()).toEqual(['one'])
})

it('neither sends nor replaces a draft that was there', async () => {
  await open()
  await type('half a thought')
  await ask('two')
  expect(questions()).toEqual(['two'])
  expect(section.inputValue).toBe('half a thought')
})

it('waits in the composer for a model, then sends itself', async () => {
  useHomeStore.getState().setSelectedModelId('')
  await ask('two')
  await open()
  expect(view).toBe('welcome')
  expect(section.inputValue).toBe('two')
  expect(questions()).toEqual([])
  await act(async () => {
    await new Promise((done) => requestAnimationFrame(done))
  })
  expect(document.activeElement).toBe(host.querySelector('textarea'))

  await settled(() => useHomeStore.getState().setSelectedModelId('model-a'))
  expect(questions()).toEqual(['two'])
  expect(section.inputValue).toBe('')
})

it('becomes an ordinary draft once it is edited', async () => {
  useHomeStore.getState().setSelectedModelId('')
  await ask('two')
  await open()
  await type('two and')
  await settled(() => useHomeStore.getState().setSelectedModelId('model-a'))
  expect(questions()).toEqual([])
  expect(section.inputValue).toBe('two and')
})

it.each([
  ['', 'two'],
  ['half a thought', 'half a thought\n\ntwo'],
])('stays in the composer without a model (%j)', async (draft, kept) => {
  useHomeStore.getState().setSelectedModelId('')
  models.starting = null
  await open()
  if (draft) await type(draft)
  await ask('two')
  expect(section.inputValue).toBe(kept)
  // Choosing a model later is not a request to send.
  await settled(() => useHomeStore.getState().setSelectedModelId('model-a'))
  expect(questions()).toEqual([])
  expect(section.inputValue).toBe(kept)
})

it('is not sent by a later visit when its own was held', async () => {
  await ask('two')
  visit = undefined
  await open()
  expect(questions()).toEqual([])
  expect(section.inputValue).toBe('')
})

it('joins a conversation whose queued messages it would drop', async () => {
  await open()
  await type('one')
  await send()
  await settled(() => section.onQueue('queued'))
  await answers[0].breakOff()
  await ask('two')
  expect(questions()).toEqual(['one'])
  expect(section.inputValue).toBe('two')
  expect(
    currentHomeSession()
      .queue.state.getState()
      .items.map(({ text }) => text),
  ).toEqual(['queued'])
})

it('is dropped when somebody else has signed in', async () => {
  await ask('two', 'b:tenant-b')
  await open()
  expect(questions()).toEqual([])
  expect(section.inputValue).toBe('')
  expect(useHomeStore.getState().question).toBeNull()
})

it.each([
  { saved: undefined, choice: undefined, sent: 1 },
  { saved: undefined, choice: null, sent: undefined },
  { saved: true, choice: undefined, sent: undefined },
  { saved: false, choice: undefined, sent: undefined },
  { saved: true, choice: 0 as const, sent: 0 },
  { saved: false, choice: 4 as const, sent: 4 },
])(
  'sends the selected search depth once (app=$saved, choice=$choice)',
  async ({ saved, choice, sent }) => {
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue({
      id: 'new',
      messages: [],
      reference: [],
    })
    const complete = vi
      .spyOn(conversationAPI, 'completion')
      .mockReturnValue(new Promise(() => undefined))
    useHomeStore.getState().selectApp({
      ...app,
      kb_ids: ['kb'],
      prompt_config: {
        ...app.prompt_config,
        system: 'Use {knowledge}',
        reasoning: saved,
      },
    })
    await open()
    await settled(() => useHomeStore.getState().setRetrievalDepth(choice))
    await type('search')
    await send()
    await vi.waitFor(() => expect(complete).toHaveBeenCalledTimes(1))
    const request = complete.mock.calls[0][0]
    if (sent === undefined) expect(request).not.toHaveProperty('reasoning')
    else expect(request.reasoning).toBe(sent)
    expect(useHomeStore.getState().retrievalDepth).toBeUndefined()
  },
)

it('keeps the chosen documents with the conversation of one app', async () => {
  vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue({
    id: 'new',
    messages: [],
    reference: [],
  })
  const complete = vi
    .spyOn(conversationAPI, 'completion')
    .mockReturnValue(new Promise(() => undefined))
  const contracts = {
    ...app,
    kb_ids: ['kb'],
    prompt_config: { ...app.prompt_config, system: 'Use {knowledge}' },
  }
  await open()
  expect(documents).toBeNull()
  await settled(() => useHomeStore.getState().selectApp(contracts))
  await settled(() => documents!.setDocIds(['main']))
  await settled(() =>
    useHomeStore.getState().selectApp({ ...contracts, id: 'other' }),
  )
  expect(documents!.docIds).toEqual([])
  await settled(() => useHomeStore.getState().selectApp(contracts))
  expect(documents!.docIds).toEqual(['main'])

  await type('Limited')
  await send()
  await vi.waitFor(() => expect(complete).toHaveBeenCalledTimes(1))
  expect(complete.mock.calls[0][0].messages.at(-1)!.doc_ids).toEqual(['main'])
  // It has an address by now, and goes on with the same documents.
  expect(router.state.location.pathname).toBe('/home/app/new')
  expect(documents!.docIds).toEqual(['main'])

  await settled(() => section.onQueue('Next'))
  await settled(() => documents!.setDocIds([]))
  expect(currentHomeSession().queue.state.getState().items[0]).toMatchObject({
    text: 'Next',
    options: { docIds: ['main'] },
  })
  // A new conversation starts without them.
  await settled(() => router.navigate('/home'))
  expect(documents!.docIds).toEqual([])
})

it.each([
  ['0', 0],
  ['1', 1],
  ['4', 4],
  ['inherit', undefined],
] as const)(
  'restores the saved app choice %s for an actual Home request',
  async (stored, expected) => {
    const active = {
      ...app,
      tenant_id: 'owner',
      status: '1',
      kb_ids: ['kb'],
      prompt_config: { ...app.prompt_config, system: 'Use {knowledge}' },
    }
    useAuthStore.setState({ isAuthenticated: true })
    const key = depthStorageKey(useAuthStore.getState(), active)!
    localStorage.setItem(key, stored)
    try {
      vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue({
        id: 'new',
        messages: [],
        reference: [],
      })
      const sendRequest = vi
        .spyOn(conversationAPI, 'completion')
        .mockReturnValue(new Promise(() => undefined))
      useHomeStore.getState().selectApp(active)
      await open()
      await type('Try the saved depth')
      await send()
      await vi.waitFor(() => expect(sendRequest).toHaveBeenCalledOnce())
      const [request] = sendRequest.mock.calls[0]
      if (expected === undefined)
        expect(request).not.toHaveProperty('reasoning')
      else expect(request.reasoning).toBe(expected)
      expect(localStorage.getItem(key)).toBe(stored)
    } finally {
      localStorage.removeItem(key)
      await settled(() => useAuthStore.setState({ isAuthenticated: false }))
    }
  },
)
