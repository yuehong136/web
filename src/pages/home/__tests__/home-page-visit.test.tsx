import { act, type Ref } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { conversationAPI } from '@/api/conversation'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import type { ChatSection } from '../components/ChatSection'
import { HomePage } from '../HomePage'
import { currentHomeSession, resetHomeSession } from '../session/home-session'
import { deferred } from '../hooks/__tests__/stream-fixtures'
import { openAnswers, person, settled } from '../session/__tests__/home-visit'
import { streamMCPAgentChat } from '../utils/mcp-agent-stream'

// The page over its session: what is written, queued and asked for elsewhere
// is still in order after a visit to another page.

type Section = Pick<
  Parameters<typeof ChatSection>[0],
  | 'inputValue'
  | 'onInputChange'
  | 'onSend'
  | 'queue'
  | 'onQueue'
  | 'onEditQueued'
  | 'scrollMemory'
>
let section: Section
let view: 'welcome' | 'conversation'

vi.mock('../utils/mcp-agent-stream', () => ({ streamMCPAgentChat: vi.fn() }))
vi.mock('@/lib/idle', () => ({ whenSettled: () => () => undefined }))
vi.mock('../hooks/use-starting-model', () => ({
  useStartingModel: () => undefined,
}))
vi.mock('../components/WelcomeSection', () => ({
  WelcomeSection: ({
    composerRef,
    ...props
  }: Section & { composerRef: Ref<HTMLDivElement> }) => {
    section = props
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
    view = 'conversation'
    return null
  },
}))

const queryClient = new QueryClient()
let answers: ReturnType<typeof openAnswers>
let host: HTMLDivElement
let root: Root | null = null
const open = () => {
  root = createRoot(host)
  return settled(() =>
    root!.render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}
const leave = async () => {
  await act(async () => root?.unmount())
  root = null
}
const nextFrame = () =>
  act(async () => {
    await new Promise((done) => requestAnimationFrame(done))
  })
const type = (text: string) => settled(() => section.onInputChange(text))
const send = () => settled(() => section.onSend())
const queue = () => settled(() => section.onQueue!(section.inputValue))
const waiting = () => section.queue!.items.map(({ text }) => text)
const contents = () =>
  currentHomeSession()
    .transcript.getMessages()
    .map(({ content }) => content)

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.mocked(streamMCPAgentChat).mockReset()
  answers = openAnswers(streamMCPAgentChat)
  useHomeStore.getState().reset()
  useHomeStore.getState().setSelectedModelId('model-a')
  useAuthStore.setState({ user: person('a'), token: 'token-a' })
  resetHomeSession()
  host = document.createElement('div')
  document.body.append(host)
  await open()
})
afterEach(async () => {
  await leave()
  resetHomeSession()
  host.remove()
  useAuthStore.setState({ user: null, token: null })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('is found again as it was left: answer, queue, draft and place', async () => {
  await type('one')
  await send()
  expect(view).toBe('conversation')
  await type('  two  ')
  await queue()
  expect(waiting()).toEqual(['two'])
  expect(section.inputValue).toBe('')
  await type('half a thought')
  const place = { at: 'read', row: { id: 'x', offset: -20 } } as const
  section.scrollMemory!.write(place)
  await leave()
  answers[0].write('re: one')

  await open()
  expect(view).toBe('conversation')
  expect(contents()).toEqual(['one', 're: one'])
  expect(waiting()).toEqual(['two'])
  expect(section.inputValue).toBe('half a thought')
  expect(section.scrollMemory!.read()).toBe(place)
})

it('puts a queued message in front of what is being written', async () => {
  await type('one')
  await send()
  await type('two')
  await queue()
  await type('three')
  const [{ id }] = section.queue!.items
  await settled(() => section.onEditQueued!(id))
  expect(section.inputValue).toBe('two\n\nthree')
  expect(waiting()).toEqual([])
})

it('answers a new chat asked for on another page once, on arrival', async () => {
  await type('one')
  await send()
  await leave()
  useHomeStore.getState().startNewConversation()

  await open()
  expect(view).toBe('welcome')
  expect(contents()).toEqual([])
  await nextFrame()
  expect(document.activeElement).toBe(host.querySelector('textarea'))

  await type('two')
  await send()
  await leave()
  await open()
  expect(contents()).toEqual(['two', ''])
})

it('gives the question back when its conversation cannot be created', async () => {
  const created = deferred<never>()
  vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
    created.promise,
  )
  const failed = vi.spyOn(toast, 'error').mockReturnValue(1)
  await act(async () =>
    useHomeStore.getState().selectApp({ id: 'app', name: 'App' } as DialogApp),
  )
  await type('one')
  await send()
  expect(section.inputValue).toBe('')
  await type('two')
  await settled(() => created.reject(new Error('down')))
  expect(section.inputValue).toBe('one\n\ntwo')
  await nextFrame()
  expect(document.activeElement).toBe(host.querySelector('textarea'))
  expect(failed).toHaveBeenCalledOnce()
})
