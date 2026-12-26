import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import { createInitialAgentTimelineState } from '@/lib/streaming'
import type { UserInfo } from '@/types/api'
import { useHomeChat } from '../../hooks/useHomeChat'
import type { streamMCPAgentChat } from '../../utils/mcp-agent-stream'

type Options = Parameters<typeof useHomeChat>[0]
type Chat = ReturnType<typeof useHomeChat>

export const person = (id: string) =>
  ({ id, tenant_id: `tenant-${id}` }) as UserInfo

/** Runs a change and everything it starts, lazily loaded modules included. */
export const settled = (change: () => unknown) =>
  act(async () => {
    change()
    await vi.dynamicImportSettled()
  })

/** Home's chat hook, opened and left the way navigation does. */
export function createHomeVisit(defaults: Partial<Options> = {}) {
  const queryClient = new QueryClient()
  const container = document.createElement('div')
  const view: { chat: Chat | null } = { chat: null }
  let root: Root | null = null
  let options: Options = {
    selectedMCPIds: [],
    selectedModelId: 'model-a',
    selectedApp: null,
    selectedConversationId: null,
    identity: 'a:tenant-a',
    ...defaults,
  }
  const show = (chat: Chat) => {
    view.chat = chat
  }
  function Surface(props: Options) {
    const chat = useHomeChat(props)
    useEffect(() => show(chat), [chat])
    return null
  }
  return {
    get chat() {
      return view.chat!
    },
    contents: () =>
      view.chat!.transcript.getMessages().map(({ content }) => content),
    open: async (changes: Partial<Options> = {}) => {
      options = { ...options, ...changes }
      root ??= createRoot(container)
      await settled(() =>
        root!.render(
          <QueryClientProvider client={queryClient}>
            <Surface {...options} />
          </QueryClientProvider>,
        ),
      )
    },
    leave: async () => {
      await act(async () => root?.unmount())
      root = null
    },
  }
}

/** Model answers the test writes and ends one by one. */
export function openAnswers(stream: typeof streamMCPAgentChat) {
  const answers: {
    question: string | undefined
    history: string[]
    signal: AbortSignal
    write: (answer: string) => void
    complete: () => Promise<void>
    /** The connection ends before the answer does. */
    breakOff: () => Promise<void>
  }[] = []
  vi.mocked(stream).mockImplementation(
    ({ request, signal, onState }) =>
      new Promise((resolve) => {
        const messages = request.messages.map(({ content }) => String(content))
        const frame = createInitialAgentTimelineState()
        let answer = ''
        signal.addEventListener('abort', () => resolve({ reason: 'aborted' }))
        const end = (final: boolean) =>
          settled(() => {
            if (final) onState({ ...frame, answer, final })
            resolve({ reason: 'eof' })
          })
        answers.push({
          question: messages.at(-1),
          history: messages.slice(0, -1),
          signal,
          write: (text) => {
            answer = text
            act(() => onState({ ...frame, answer }))
          },
          complete: () => end(true),
          breakOff: () => end(false),
        })
      }),
  )
  return answers
}
