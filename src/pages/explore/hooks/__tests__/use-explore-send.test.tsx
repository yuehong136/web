import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { defaultChatSettings } from '@/components/chat/ChatSettingsPanel'
import { useTranscript } from '@/lib/chat/transcript-store'
import { useAuthStore } from '@/stores/auth'
import { useExploreConversation } from '@/pages/explore/hooks/use-explore-conversation'
import { useExploreSend } from '@/pages/explore/hooks/use-explore-send'

const autoRead = vi.hoisted(() => ({ prepare: vi.fn(), read: vi.fn() }))
vi.mock('@/lib/auto-read', () => ({ prepareAutoRead: autoRead.prepare }))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const frame = (event: unknown) => `data: ${JSON.stringify(event)}\n\n`
const response = (events: unknown[]) =>
  new Response(events.map(frame).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  })

describe('Explore send lifecycle and ownership', () => {
  let root: Root
  let host: HTMLDivElement
  let client: QueryClient
  let session: ReturnType<typeof useExploreConversation>
  /** The latest messages, including a streamed write not drawn yet. */
  const shown = () => session.transcript.getMessages()
  let send: ReturnType<typeof useExploreSend>
  let selectedModel: string
  let selectedApp: string
  let tts: boolean
  let thinkingMode: 'enabled' | 'disabled' | undefined
  let retrievalDepth: 0 | 4 | undefined
  let canSearch: boolean
  let docIds: readonly string[] | undefined
  const originalIdentity = useAuthStore.getState().token
  const file = {
    id: 'uploaded',
    name: 'pic.png',
    extension: 'png',
    size: 42,
    mime_type: 'image/png',
    created_at: 123,
  }
  let uploadedAttachments: (typeof file)[] = []
  const clearFiles = vi.fn()
  const refetch = vi.fn()
  const setInputValue = vi.fn()

  function Probe() {
    session = useExploreConversation()
    send = useExploreSend({
      conversation: session,
      selectedApp,
      selectedModel,
      appModelReference: 'app-model@OpenAI',
      settings: { ...defaultChatSettings, tts },
      canSearch,
      thinkingMode,
      retrievalDepth,
      docIds,
      enableInternet: false,
      uploadedAttachments,
      clearUploadFiles: clearFiles,
      setInputValue,
      refetchConversations: refetch,
    })
    const drawn = useTranscript(session.transcript, (state) => state.messages)
    return (
      <>
        {drawn
          .map(
            (message) => `${message.content}:${message.runPhase ?? 'unknown'}`,
          )
          .join('|')}
      </>
    )
  }

  const render = () =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      ),
    )

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    useAuthStore.setState({ token: 'identity-A' })
    uploadedAttachments = []
    clearFiles.mockClear()
    refetch.mockClear()
    setInputValue.mockClear()
    selectedApp = ''
    thinkingMode = undefined
    retrievalDepth = undefined
    canSearch = true
    docIds = undefined
    tts = false
    autoRead.read.mockReset()
    autoRead.prepare.mockReset().mockReturnValue({ read: autoRead.read })
    selectedModel = 'fixture-model'
    host = document.createElement('div')
    document.body.append(host)
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    root = createRoot(host)
    vi.spyOn(conversationAPI, 'chatServiceStream').mockResolvedValue(
      response([{ data: true }]),
    )
    vi.spyOn(conversationAPI, 'completion').mockResolvedValue(
      response([{ data: true }]),
    )
    await render()
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    client.clear()
    host.remove()
    useAuthStore.setState({ token: originalIdentity })
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const ask = async (app: string, on: boolean, answer: Response) => {
    selectedApp = app
    tts = on
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue({
      id: 'session',
    } as ConversationSession)
    vi.mocked(conversationAPI.completion).mockResolvedValueOnce(answer)
    await render()
    await act(async () => {
      const sending = send('Question')
      // In the click itself, before anything is awaited.
      expect(autoRead.prepare).toHaveBeenCalledTimes(app && on ? 1 : 0)
      await sending
    })
  }

  it('reads an answer aloud once it is complete, where the app says so', async () => {
    await ask(
      'app',
      true,
      response([{ data: { answer: 'A' } }, { data: true }]),
    )
    expect(autoRead.read).toHaveBeenCalledExactlyOnceWith(shown()[1].id)
  })

  it.each([
    ['the app does not say so', 'app', false, [{ data: true }]],
    ['no app answers', '', true, [{ data: true }]],
    [
      'the answer failed',
      'app',
      true,
      [
        { data: { answer: 'A' } },
        { code: 500, message: 'no', data: { answer: '**ERROR**: no' } },
      ],
    ],
    ['the stream broke off', 'app', true, [{ data: { answer: 'A' } }]],
  ] as const)('reads nothing aloud when %s', async (_, app, on, events) => {
    await ask(app, on, response([...events]))
    expect(autoRead.read).not.toHaveBeenCalled()
  })

  it('captures the sending model and provider while subsequent selection and cache change', async () => {
    const pending = deferred<Response>()
    vi.mocked(conversationAPI.chatServiceStream).mockReturnValueOnce(
      pending.promise,
    )
    selectedModel = '117'
    await act(async () => {
      client.setQueryData(['llm', 'myLLMs'], {
        OpenAI: {
          tags: 'chat',
          llm: [
            { id: 117, name: 'Original model', type: 'chat', used_token: 0 },
          ],
        },
      })
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      )
    })
    let sending!: Promise<void> | false
    await act(async () => {
      sending = send('Question')
    })
    selectedModel = '118'
    await act(async () => {
      client.setQueryData(['llm', 'myLLMs'], {})
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      )
      pending.resolve(response([{ data: 'Answer' }, { data: true }]))
      await sending
    })
    expect(shown()[1].modelIdentity).toEqual({
      reference: '117',
      label: 'Original model',
      provider: 'OpenAI',
    })
    expect(conversationAPI.chatServiceStream).toHaveBeenCalledWith(
      expect.objectContaining({
        llm_name: '117',
        messages: [{ role: 'user', content: 'Question' }],
      }),
      expect.anything(),
    )
  })

  it('keeps an explicit depth on a failed app question and retries without direct-chat fallback', async () => {
    selectedApp = 'app-A'
    thinkingMode = 'disabled'
    retrievalDepth = 0
    vi.spyOn(conversationAPI, 'createConversation')
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({ id: 'session' } as ConversationSession)
    await render()
    await act(async () => {
      await send('Question')
    })
    expect(shown()[1].runPhase).toBe('failed')
    expect(conversationAPI.chatServiceStream).not.toHaveBeenCalled()
    const original = shown()[0]
    expect(original.retrievalDepth).toBe(0)
    expect(original.thinkingMode).toBe('disabled')
    thinkingMode = 'enabled'
    retrievalDepth = 4
    await render()
    await act(async () => {
      await send(original.content, {
        base: [],
        thinkingMode: original.thinkingMode,
        retrievalDepth: original.retrievalDepth,
      })
    })
    const completion = vi.mocked(conversationAPI.completion)
    expect(completion.mock.calls[0][0]).toMatchObject({
      thinking: 'disabled',
      reasoning: 0,
      regenerate: true,
    })
    expect(completion.mock.calls[0][0].messages[0]).not.toHaveProperty(
      'retrievalDepth',
    )
    await act(async () => {
      await send('Next')
    })
    expect(completion.mock.calls[0][0].messages[0]).not.toHaveProperty(
      'thinkingMode',
    )
    expect(completion.mock.calls[1][0].thinking).toBe('enabled')
    expect(completion.mock.calls[1][0].reasoning).toBe(4)
  })

  it('sends each question with the documents it was limited to', async () => {
    selectedApp = 'app-A'
    docIds = ['main', 'second']
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue({
      id: 'session',
    } as ConversationSession)
    await render()
    await act(async () => {
      await send('Limited')
    })
    docIds = []
    await render()
    await act(async () => {
      await send('Everything')
    })
    const completion = vi.mocked(conversationAPI.completion)
    const sent = () =>
      completion.mock.calls
        .at(-1)![0]
        .messages.filter(({ role }) => role === 'user')
        .map((message) => message.doc_ids)
    expect(sent()).toEqual([['main', 'second'], undefined])
    // The service refuses an empty list: it would search nothing.
    expect(completion.mock.calls.at(-1)![0].messages.at(-1)).not.toHaveProperty(
      'doc_ids',
    )

    // Asked again, a question keeps its own documents.
    docIds = ['other']
    await render()
    const [question] = shown()
    await act(async () => {
      await send(question.content, { base: [], docIds: question.docIds })
    })
    expect(sent()).toEqual([['main', 'second']])

    // The app has no datasets any more.
    canSearch = false
    await render()
    await act(async () => {
      await send(question.content, { base: [], docIds: question.docIds })
    })
    expect(sent()).toEqual([undefined])
    expect(shown()[0].docIds).toBeUndefined()
  })

  it('never answers a limited question without its documents', async () => {
    selectedApp = 'app-A'
    docIds = ['main']
    vi.spyOn(conversationAPI, 'createConversation').mockRejectedValue(
      new Error('unavailable'),
    )
    await render()
    await act(async () => {
      await send('Limited')
    })
    expect(shown()[1].runPhase).toBe('failed')
    expect(conversationAPI.chatServiceStream).not.toHaveBeenCalled()
  })

  it.each(['refused', 'invalid'] as const)(
    'keeps an image question in the app and retries once after %s creation',
    async (reason) => {
      const create = vi.spyOn(conversationAPI, 'createConversation')
      if (reason === 'refused')
        create.mockRejectedValueOnce(new Error('unavailable'))
      else
        create.mockResolvedValueOnce({ id: ' ', messages: [], reference: [] })
      create.mockResolvedValueOnce({ id: 'saved', messages: [], reference: [] })
      uploadedAttachments = [file]
      selectedApp = 'app-A'
      await render()
      await act(async () => {
        await send('   ')
      })
      const [question, failed] = shown()
      expect(failed.runPhase).toBe('failed')
      expect(failed.modelIdentity).toMatchObject({
        reference: 'app-model@OpenAI',
      })
      expect(question.files).toEqual([file])
      expect(question.content.trim()).not.toBe('')
      expect(conversationAPI.completion).not.toHaveBeenCalled()
      expect(conversationAPI.chatServiceStream).not.toHaveBeenCalled()
      expect(clearFiles).toHaveBeenCalledTimes(1)
      await act(async () => {
        await send(question.content, {
          base: [],
          questionId: question.id,
          files: question.files,
        })
      })
      expect(conversationAPI.chatServiceStream).not.toHaveBeenCalled()
      expect(conversationAPI.completion).toHaveBeenCalledTimes(1)
      const body = vi.mocked(conversationAPI.completion).mock.calls[0][0]
      expect(body).toMatchObject({
        chat_id: 'app-A',
        session_id: 'saved',
        messages: [{ id: question.id, role: 'user', files: [file] }],
      })
      expect(clearFiles).toHaveBeenCalledTimes(1)
      expect(shown().filter((m) => m.role === 'user')).toHaveLength(1)
    },
  )

  it('does not discard an uploaded file or a new draft at the text-only direct entrance', async () => {
    uploadedAttachments = [file]
    await render()
    expect(send('')).toBe(false)
    expect(send('with a file')).toBe(false)
    expect(shown()).toHaveLength(0)
    expect(clearFiles).not.toHaveBeenCalled()
    expect(setInputValue).not.toHaveBeenCalled()
    expect(conversationAPI.chatServiceStream).not.toHaveBeenCalled()
    selectedApp = 'app-A'
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValueOnce({
      id: 'saved',
      messages: [],
      reference: [],
    })
    await render()
    await act(async () => {
      await send('with a file')
    })
    expect(conversationAPI.completion).toHaveBeenCalledTimes(1)
    expect(
      vi.mocked(conversationAPI.completion).mock.calls[0][0].messages[0].files,
    ).toEqual([file])
  })

  it('regenerating from earlier messages asks the server to replace the stored branch', async () => {
    selectedApp = 'app-A'
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue({
      id: 'saved-conversation',
      messages: [],
      reference: [],
    })
    const rename = vi
      .spyOn(conversationAPI, 'renameConversation')
      .mockResolvedValue({
        id: 'saved-conversation',
        messages: [],
        reference: [],
      })
    await render()
    await act(async () => {
      await send('First question')
    })
    await act(async () => {
      await send('First question again', { base: [] })
    })
    expect(conversationAPI.createConversation).toHaveBeenCalledTimes(1)
    // It has a name by then, perhaps one the reader gave it.
    expect(rename).not.toHaveBeenCalled()
    const request = vi.mocked(conversationAPI.completion).mock.calls.at(-1)![0]
    expect(request).toMatchObject({
      chat_id: 'app-A',
      session_id: 'saved-conversation',
      regenerate: true,
    })
    expect(request.messages.map((message) => message.content)).toEqual([
      'First question again',
    ])
  })

  it('sends the answers before a regenerated one back with their rating and time', async () => {
    selectedApp = 'app-A'
    const saved = {
      thumbup: false,
      feedback: 'No source.',
      created_at: 1766640000.25,
    }
    vi.spyOn(conversationAPI, 'getConversationDetail').mockResolvedValue({
      id: 'saved-conversation',
      messages: [
        { role: 'user', id: 'q1', content: 'First' },
        { role: 'assistant', id: 'q1', content: 'One', ...saved },
        { role: 'user', id: 'q2', content: 'Second' },
        { role: 'assistant', id: 'q2', content: 'Two', thumbup: true },
      ],
      reference: [],
    })
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      ),
    )
    await act(async () => {
      await session.fetchConversationDetail('app-A', 'saved-conversation')
    })
    await act(async () => {
      await send('Second', { base: shown().slice(0, 2) })
    })
    const request = vi.mocked(conversationAPI.completion).mock.calls.at(-1)![0]
    expect(request.regenerate).toBe(true)
    expect(request.messages).toEqual([
      { role: 'user', id: 'q1', content: 'First' },
      { role: 'assistant', id: 'q1', content: 'One', ...saved },
      expect.objectContaining({ role: 'user', content: 'Second' }),
    ])
    expect(request.messages[2].thumbup).toBeUndefined()
  })

  it('clears the draft when it is sent, and leaves it when an earlier question is asked again', async () => {
    await act(async () => {
      await send('Question')
    })
    expect(setInputValue.mock.calls).toEqual([['']])
    // What the reader wrote while the first answer arrived is not this turn.
    await act(async () => {
      await send('Question', { base: [] })
    })
    expect(setInputValue).toHaveBeenCalledTimes(1)
    expect(shown().map((message) => message.content)).toEqual(['Question', ''])
  })

  it('restores persisted turn identity after history navigation and keeps it on later saves', async () => {
    selectedApp = 'app-A'
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue({
      id: 'saved-conversation',
      messages: [],
      reference: [],
    })
    await render()
    await act(async () => {
      await send('First question')
    })
    const request = vi.mocked(conversationAPI.completion).mock.calls.at(-1)![0]
    expect(conversationAPI.createConversation).toHaveBeenCalledWith(
      'app-A',
      'First question',
    )
    expect(request).toMatchObject({
      chat_id: 'app-A',
      session_id: 'saved-conversation',
      regenerate: false,
    })
    const sent = request.messages
    const lastUser = sent.at(-1)!
    expect(lastUser.model_identity).toEqual({
      reference: 'app-model@OpenAI',
      label: 'app-model',
      provider: 'OpenAI',
    })
    vi.spyOn(conversationAPI, 'getConversationDetail').mockResolvedValue({
      id: 'saved-conversation',
      messages: [
        ...sent,
        { role: 'assistant', id: lastUser.id, content: 'Saved answer' },
      ],
      reference: [],
    })
    await act(async () => session.resetConversation('another'))
    await act(async () => {
      await session.fetchConversationDetail('app-A', 'saved-conversation')
    })
    expect(shown().at(-1)?.modelIdentity).toEqual(lastUser.model_identity)
    await act(async () => {
      await send('Next question')
    })
    const next = vi.mocked(conversationAPI.completion).mock.calls.at(-1)![0]
      .messages
    expect(
      next.find((message) => message.content === 'Saved answer')
        ?.model_identity,
    ).toEqual(lastUser.model_identity)
    expect(next).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ contextManifest: expect.anything() }),
      ]),
    )
  })

  it.each(['fallback', 'completion'] as const)(
    'projects EOF as interrupted for %s mode without losing the answer',
    async (mode) => {
      const fixture = response([{ data: { answer: 'Partial answer' } }])
      if (mode === 'fallback')
        vi.mocked(conversationAPI.chatServiceStream).mockResolvedValue(fixture)
      else {
        vi.mocked(conversationAPI.completion).mockResolvedValue(fixture)
        // 应用会话总是属于某个应用
        selectedApp = 'app-A'
        await act(async () =>
          root.render(
            <QueryClientProvider client={client}>
              <Probe />
            </QueryClientProvider>,
          ),
        )
        await act(async () =>
          session.setSelectedConversationDetail({ id: 'current' }),
        )
      }
      await act(async () => {
        await send('Question')
      })
      expect(shown().map((message) => message.content)).toEqual([
        'Question',
        'Partial answer',
      ])
      expect(shown()[1].runPhase).toBe('interrupted')
      expect(session.isStreaming).toBe(false)
    },
  )

  it('retains a failed message and body despite a following success frame', async () => {
    vi.mocked(conversationAPI.chatServiceStream).mockResolvedValue(
      response([
        { data: 'Partial answer' },
        { retcode: 500, retmsg: 'sensitive provider details', data: '' },
        { data: true },
      ]),
    )
    await act(async () => {
      await send('Question')
    })
    expect(shown()[1]).toMatchObject({
      content: 'Partial answer',
      runPhase: 'failed',
    })
    expect(host.textContent).not.toContain('sensitive')
  })

  it('keeps the question and a failed assistant outcome when the request itself fails', async () => {
    vi.mocked(conversationAPI.chatServiceStream).mockRejectedValue(
      new Error('private backend error'),
    )
    await act(async () => {
      await send('Question')
    })
    expect(shown().map((message) => message.content)).toEqual(['Question', ''])
    expect(shown()[1].runPhase).toBe('failed')
    expect(session.isStreaming).toBe(false)
  })

  it('stops a pending request locally, preserves its row and rejects its response after a new send', async () => {
    const pending = deferred<Response>()
    vi.mocked(conversationAPI.chatServiceStream).mockReturnValueOnce(
      pending.promise,
    )
    let oldSend!: Promise<void> | false
    await act(async () => {
      oldSend = send('Old question')
    })
    await act(async () => session.abortChat())
    expect(shown()[1].runPhase).toBe('locallyStopped')
    await act(async () => {
      await send('New question')
    })
    expect(shown()[3].runPhase).toBe('completed')
    await act(async () => {
      pending.resolve(response([{ data: 'stale answer' }, { data: true }]))
      await oldSend
    })
    expect(shown().map((message) => message.content)).toEqual([
      'Old question',
      '',
      'New question',
      '',
    ])
    expect(shown()[1].runPhase).toBe('locallyStopped')
    expect(shown()[3].runPhase).toBe('completed')
  })

  it('does not attach a late created conversation to the newly selected session', async () => {
    const creation = deferred<ConversationSession>()
    vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
      creation.promise,
    )
    selectedApp = 'app-A'
    await render()
    let oldSend!: Promise<void> | false
    await act(async () => {
      oldSend = send('Old question')
    })
    await act(async () => session.resetConversation('B'))
    await act(async () => {
      creation.resolve({ id: 'A', messages: [], reference: [] })
      await oldSend
    })
    expect(session.activeConversationKey).toBe('B')
    expect(shown()).toEqual([])
    expect(session.selectedConversationDetail).toBeNull()
    expect(conversationAPI.completion).not.toHaveBeenCalled()
    expect(conversationAPI.chatServiceStream).not.toHaveBeenCalled()
    expect(refetch).not.toHaveBeenCalled()
  })

  it('stopping during conversation creation records a local outcome and opens no stream', async () => {
    const creation = deferred<ConversationSession>()
    vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
      creation.promise,
    )
    selectedApp = 'app-A'
    await render()
    let oldSend!: Promise<void> | false
    await act(async () => {
      oldSend = send('Question')
    })
    await act(async () => session.abortChat())
    expect(shown()[1].runPhase).toBe('locallyStopped')
    await act(async () => {
      creation.resolve({ id: 'A', messages: [], reference: [] })
      await oldSend
    })
    expect(conversationAPI.completion).not.toHaveBeenCalled()
    expect(conversationAPI.chatServiceStream).not.toHaveBeenCalled()
    expect(session.selectedConversationDetail).toBeNull()
  })

  it('changing identity clears local messages and prevents late responses from entering a new account', async () => {
    const pending = deferred<Response>()
    vi.mocked(conversationAPI.chatServiceStream).mockReturnValueOnce(
      pending.promise,
    )
    let oldSend!: Promise<void> | false
    await act(async () => {
      oldSend = send('Private account A question')
    })
    const oldSignal = vi.mocked(conversationAPI.chatServiceStream).mock
      .calls[0][1].signal
    await act(async () => useAuthStore.setState({ token: 'identity-B' }))
    expect(oldSignal.aborted).toBe(true)
    await act(async () => {
      await send('Account B question')
    })
    await act(async () => {
      pending.resolve(
        response([{ data: 'Private account A answer' }, { data: true }]),
      )
      await oldSend
    })
    expect(shown().map((message) => message.content)).toEqual([
      'Account B question',
      '',
    ])
    expect(shown()[1].runPhase).toBe('completed')
    expect(session.isStreaming).toBe(false)
  })

  it('never shares a pending history query across identity changes even with the same conversation id', async () => {
    const old = deferred<ConversationSession>()
    const get = vi
      .spyOn(conversationAPI, 'getConversationDetail')
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce({
        id: 'same-id',
        messages: [{ role: 'assistant', content: 'Account B history' }],
        reference: [],
      })
    let history!: Promise<void>
    await act(async () => {
      history = session.fetchConversationDetail('app-A', 'same-id')
    })
    await act(async () => useAuthStore.setState({ token: 'identity-B' }))
    await act(async () => {
      await session.fetchConversationDetail('app-A', 'same-id')
    })
    await act(async () => {
      old.resolve({
        id: 'same-id',
        messages: [{ role: 'assistant', content: 'Account A history' }],
        reference: [],
      })
      await history
    })
    expect(get).toHaveBeenCalledTimes(2)
    expect(shown()[0].content).toBe('Account B history')
    expect(shown()[0].runPhase).toBeUndefined()
  })

  it('keeps the first terminal outcome and content when local stop or late writes race it', async () => {
    let run!: NonNullable<ReturnType<typeof session.beginRun>>
    await act(async () => {
      run = session.beginRun('assistant-1')!
      session.transcript.setMessages([
        {
          id: 'assistant-1',
          role: 'assistant',
          content: '',
          runPhase: 'running',
        },
      ])
      run.update({ runPhase: 'completed', content: 'Final content' })
      run.update({ runPhase: 'failed', content: 'late error' })
      session.abortChat()
    })
    expect(shown()[0]).toMatchObject({
      runPhase: 'completed',
      content: 'Final content',
    })
    expect(run.isCurrent()).toBe(false)
    expect(session.isStreaming).toBe(false)
  })
})
