import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { createInitialConfig } from '../constants'
import { useCreateAppPreview } from '../hooks/use-create-app-preview'
import type { AppConfig } from '../types'

const autoRead = vi.hoisted(() => ({ prepare: vi.fn(), read: vi.fn() }))
vi.mock('@/lib/auto-read', () => ({ prepareAutoRead: autoRead.prepare }))

const session = (id: string): ConversationSession => ({
  id,
  messages: [],
  reference: [],
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const sse = (answer: string, reference?: unknown) =>
  new Response(
    `data: ${JSON.stringify({ retcode: 0, data: { answer, reference, final: true } })}\n\ndata: ${JSON.stringify({ retcode: 0, data: true })}\n\n`,
    { headers: { 'content-type': 'text/event-stream' } },
  )
let root: Root
let container: HTMLDivElement
let preview!: ReturnType<typeof useCreateAppPreview>
/** The latest messages, including a streamed write not drawn yet. */
const shown = () => preview.transcript.getMessages()
/** What the interface has drawn. */
const drawn = () => preview.transcript.shown.getState()
let snapshot: AppConfig
/** How often the owner of the hook rendered: in the app, the whole editor. */
let renders = 0
function Harness({
  config = snapshot,
  id = 'app-1',
  canSend = true,
}: {
  config?: AppConfig
  id?: string
  canSend?: boolean
}) {
  const current = useCreateAppPreview({
    dialogId: id,
    savedConfig: config,
    canSend,
  })
  useEffect(() => {
    preview = current
    renders++
  })
  return null
}
beforeEach(async () => {
  autoRead.read.mockReset()
  autoRead.prepare.mockReset().mockReturnValue({ read: autoRead.read })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('zh-CN')
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  snapshot = {
    ...createInitialConfig({ name: 'Test application' }),
    llm_id: 'model-1',
  }
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Studio preview request ownership', () => {
  it('locks sends while a conversation is being created', async () => {
    const pending = deferred<ConversationSession>()
    const create = vi
      .spyOn(conversationAPI, 'createConversation')
      .mockReturnValue(pending.promise)
    const complete = vi
      .spyOn(conversationAPI, 'completion')
      .mockResolvedValue(sse('answer'))
    await act(async () => root.render(<Harness />))
    await act(async () => preview.draft.setState('first', true))
    let task!: Promise<void>
    await act(async () => {
      task = preview.handleSendPreviewMessage('first')
      await preview.handleSendPreviewMessage('second')
    })
    expect(preview.status).toBe('preparing')
    expect(create).toHaveBeenCalledOnce()
    await act(async () => preview.draft.setState('next message draft', true))
    await act(async () => {
      pending.resolve(session('conversation-1'))
      await task
    })
    expect(complete).toHaveBeenCalledOnce()
    expect(preview.status).toBe('completed')
    expect(preview.draft.getState()).toBe('next message draft')
  })
  it('reads a completed answer aloud, but not one that was left', async () => {
    snapshot = {
      ...snapshot,
      prompt_config: { ...snapshot.prompt_config, tts: true },
    }
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
      session('conversation-1'),
    )
    const pending = deferred<Response>()
    vi.spyOn(conversationAPI, 'completion')
      .mockResolvedValueOnce(sse('answer'))
      .mockReturnValueOnce(pending.promise)
    await act(async () => root.render(<Harness />))
    await act(async () => preview.handleSendPreviewMessage('first'))
    expect(autoRead.read).toHaveBeenCalledExactlyOnceWith(shown().at(-1)!.id)

    let task!: Promise<void>
    await act(async () => {
      task = preview.handleSendPreviewMessage('second')
    })
    expect(autoRead.prepare).toHaveBeenCalledTimes(2)
    await act(async () => preview.handleStopOutput())
    await act(async () => {
      pending.resolve(sse('late answer'))
      await task
    })
    expect(autoRead.read).toHaveBeenCalledTimes(1)
  })
  it('ignores a late conversation after stop and reset', async () => {
    const pending = deferred<ConversationSession>()
    vi.spyOn(conversationAPI, 'createConversation').mockReturnValue(
      pending.promise,
    )
    const complete = vi.spyOn(conversationAPI, 'completion')
    await act(async () => root.render(<Harness />))
    let task!: Promise<void>
    await act(async () => {
      task = preview.handleSendPreviewMessage('first')
      preview.handleStopOutput()
      preview.handleResetPreview()
    })
    await act(async () => {
      pending.resolve(session('late-conversation'))
      await task
    })
    expect(complete).not.toHaveBeenCalled()
    expect(preview.previewConversationId).toBeNull()
    expect(preview.status).toBe('idle')
    expect(shown()).toHaveLength(1)
  })
  it('ignores a late completion after the conversation is reset', async () => {
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
      session('conversation-1'),
    )
    const pending = deferred<Response>()
    vi.spyOn(conversationAPI, 'completion').mockReturnValue(pending.promise)
    await act(async () => root.render(<Harness />))
    let task!: Promise<void>
    await act(async () => {
      task = preview.handleSendPreviewMessage('first')
    })
    await act(async () => preview.handleResetPreview())
    await act(async () => {
      pending.resolve(sse('late answer'))
      await task
    })
    expect(shown()).toHaveLength(1)
    expect(preview.status).toBe('idle')
  })
  it('does not replace history when a new opener is saved', async () => {
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
      session('conversation-1'),
    )
    vi.spyOn(conversationAPI, 'completion').mockResolvedValue(sse('answer'))
    await act(async () => root.render(<Harness />))
    await act(async () => preview.handleSendPreviewMessage('first'))
    const messages = shown()
    const changed = {
      ...snapshot,
      prompt_config: {
        ...snapshot.prompt_config,
        prologue: 'Different opener',
      },
    }
    await act(async () => root.render(<Harness config={changed} />))
    expect(shown()).toEqual(messages)
    await act(async () => preview.handleResetPreview())
    expect(shown()[0].content).toBe('Different opener')
  })
  it('retains the model identity from sending when a different model is saved', async () => {
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
      session('conversation-1'),
    )
    vi.spyOn(conversationAPI, 'completion').mockResolvedValue(sse('answer'))
    snapshot = { ...snapshot, llm_id: 'gpt-4.1@OpenAI' }
    await act(async () => root.render(<Harness />))
    await act(async () => preview.handleSendPreviewMessage('question'))
    await act(async () =>
      root.render(
        <Harness config={{ ...snapshot, llm_id: 'deepseek@DeepSeek' }} />,
      ),
    )
    expect(shown().at(-1)?.modelIdentity).toEqual({
      reference: 'gpt-4.1@OpenAI',
      label: 'gpt-4.1',
      provider: 'OpenAI',
    })
    expect(preview.runDetails?.modelIdentity).toEqual(
      shown().at(-1)?.modelIdentity,
    )
  })
  it('blocks unsaved configurations and stale sessions even for direct calls', async () => {
    const create = vi.spyOn(conversationAPI, 'createConversation')
    await act(async () => root.render(<Harness canSend={false} />))
    await act(async () => preview.handleSendPreviewMessage('blocked'))
    expect(create).not.toHaveBeenCalled()
    await act(async () =>
      root.render(<Harness config={{ ...snapshot, llm_id: 'new-model' }} />),
    )
    await act(async () => preview.handleSendPreviewMessage('stale'))
    expect(create).not.toHaveBeenCalled()
  })
  it('does not reuse a session belonging to another application with identical settings', async () => {
    const create = vi
      .spyOn(conversationAPI, 'createConversation')
      .mockResolvedValue(session('conversation-2'))
    vi.spyOn(conversationAPI, 'completion').mockResolvedValue(sse('answer'))
    await act(async () => root.render(<Harness />))
    await act(async () => root.render(<Harness id="app-2" />))
    await act(async () => preview.handleSendPreviewMessage('blocked'))
    expect(create).not.toHaveBeenCalled()
    await act(async () => preview.handleResetPreview())
    await act(async () => preview.handleSendPreviewMessage('new session'))
    expect(create).toHaveBeenCalledWith('app-2', expect.any(String))
  })
  it('resends the stored turn IDs when retrying after a cited answer', async () => {
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
      session('conversation-1'),
    )
    const cited = { chunks: [{ id: 'doc', content: 'Evidence' }] }
    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce(sse('Reply [ID:0]', cited))
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(sse('Retried reply'))
    await act(async () => root.render(<Harness />))
    await act(async () => preview.handleSendPreviewMessage('First'))
    const id = shown()[1].id
    expect(post.mock.calls[0][1].messages).toMatchObject([
      { id, role: 'user', content: 'First' },
    ])
    await act(async () => preview.handleSendPreviewMessage('Second'))
    expect(preview.status).toBe('failed')
    expect(post.mock.calls[1][1].messages).toMatchObject([
      { id: shown()[3].id, role: 'user', content: 'Second' },
    ])
    await act(async () => preview.handleRetryPreview())
    expect(preview.status).toBe('completed')
    expect(shown()[3].id).toBe(post.mock.calls[1][1].messages[0].id)
    expect(post.mock.calls[2][1]).toMatchObject({
      pass_all_history_messages: true,
      messages: [
        post.mock.calls[0][1].messages[0],
        { id, role: 'assistant', content: 'Reply [ID:0]' },
        { id: shown()[3].id, role: 'user', content: 'Second' },
      ],
    })
    expect(shown()[2].references).toEqual(cited.chunks)
    expect(shown()[4].content).toBe('Retried reply')
  })

  it('retries the last turn explicitly without duplicating the user message', async () => {
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
      session('conversation-1'),
    )
    const complete = vi
      .spyOn(conversationAPI, 'completion')
      .mockRejectedValueOnce(new Error('private error'))
      .mockResolvedValue(sse('retry answer'))
    await act(async () => root.render(<Harness />))
    await act(async () => preview.handleSendPreviewMessage('question'))
    expect(preview.status).toBe('failed')
    await act(async () => preview.handleRetryPreview())
    expect(shown().filter((message) => message.role === 'user')).toHaveLength(1)
    expect(shown().at(-1)?.content).toBe('retry answer')
    expect(complete.mock.calls[0][0]).toMatchObject({
      chat_id: 'app-1',
      session_id: 'conversation-1',
      regenerate: false,
    })
    // 重试以本地分支替换服务端历史
    expect(complete.mock.calls[1][0].regenerate).toBe(true)
    expect(complete.mock.calls[1][0].messages).toEqual([
      {
        id: shown().find((message) => message.role === 'user')?.id,
        role: 'user',
        content: 'question',
        model_identity: { reference: 'model-1', label: 'model-1' },
      },
    ])
  })
})

/** A reply whose frames the test sends one at a time. */
function liveSSE() {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(current) {
      controller = current
    },
  })
  return {
    response: new Response(body, {
      headers: { 'content-type': 'text/event-stream' },
    }),
    send: (data: unknown, code = 0) =>
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ code, data })}\n\n`),
      ),
    end: () => controller.close(),
  }
}

/** Lets the reader of the reply run until it has done what is expected. */
const until = async (done: () => boolean) => {
  for (let turn = 0; turn < 200 && !done(); turn++)
    await new Promise<void>((resolve) => setImmediate(resolve))
  expect(done()).toBe(true)
}

describe('Studio preview streamed text', () => {
  const frames = new Map<number, FrameRequestCallback>()
  let lastFrame = 0
  const runFrame = () => {
    const pending = [...frames.values()]
    frames.clear()
    pending.forEach((callback) => callback(0))
  }
  let stream: ReturnType<typeof liveSSE>
  let task: Promise<void>

  beforeEach(async () => {
    frames.clear()
    // Frames come when the test says so, and the timer that stands in for a
    // frame in a hidden tab never does.
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++lastFrame, callback)
      return lastFrame
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    stream = liveSSE()
    vi.spyOn(conversationAPI, 'createConversation').mockResolvedValue(
      session('conversation-1'),
    )
    vi.spyOn(conversationAPI, 'completion').mockResolvedValue(stream.response)
    await act(async () => root.render(<Harness />))
    await act(async () => preview.draft.setState('question', true))
    await act(async () => {
      task = preview.handleSendPreviewMessage('question')
      await until(() => shown().length === 3)
    })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const receive = (answer: string, final = false, expected = answer) =>
    act(async () => {
      stream.send({ answer, final })
      await until(() => shown().at(-1)?.content === expected)
    })

  it('keeps repeated REST fragments through an empty final answer with citations', async () => {
    await receive('More')
    await receive('More [ID:0]', false, 'MoreMore [ID:0]')
    const reference = { chunks: [{ id: 'q', content: 'Only a citation' }] }
    await act(async () => {
      stream.send({ answer: '', reference, final: true })
      stream.send(true)
      await task
    })
    expect(drawn().messages.at(-1)).toMatchObject({
      content: 'MoreMore [ID:0]',
      references: reference.chunks,
      runPhase: 'completed',
    })
  })

  it('keeps streamed text at once, draws it with the next frame, and draws an outcome at once', async () => {
    // The question and the empty answer are drawn at once, and the draft that
    // was sent is cleared.
    expect(drawn().messages.map((message) => message.role)).toEqual([
      'assistant',
      'user',
      'assistant',
    ])
    expect(preview.draft.getState()).toBe('')
    const before = drawn()

    const rendered = renders
    await receive('Part')
    await receive(' two', false, 'Part two')
    expect(shown().at(-1)?.content).toBe('Part two')
    // No frame has passed: the interface still has what it drew last.
    expect(drawn()).toBe(before)

    await act(async () => runFrame())
    expect(drawn().messages.at(-1)?.content).toBe('Part two')
    // Neither the chunks nor a key press rendered the owner of the hook.
    await act(async () => preview.draft.setState('next', true))
    expect(renders).toBe(rendered)
    // The question is the same object: its row has nothing to render.
    expect(drawn().messages[1]).toBe(before.messages[1])
    expect(drawn().ids).toBe(before.ids)

    await receive('Part two, and the end', true)
    expect(drawn().messages.at(-1)?.content).toBe('Part two')
    await act(async () => {
      stream.send(true)
      stream.end()
      await task
    })
    expect(preview.status).toBe('completed')
    // Completed without waiting for a frame.
    expect(drawn().messages.at(-1)?.content).toBe('Part two, and the end')
    expect(frames.size).toBe(0)
  })

  it.each([false, true])(
    'keeps an unconfirmed response on EOF with final=%s',
    async (final) => {
      await receive('Partial answer', final)
      await act(async () => {
        stream.end()
        await task
      })
      expect(preview.status).toBe('interrupted')
      expect(drawn().messages.at(-1)).toMatchObject({
        content: 'Partial answer',
        runPhase: 'interrupted',
      })
      expect(preview.runDetails?.status).toBe('interrupted')
      expect(frames.size).toBe(0)
    },
  )

  it('accepts the confirmed outcome before the server closes the connection and clears obsolete citations', async () => {
    await act(async () => {
      stream.send({
        answer: 'One',
        reference: { chunks: [{ id: 'x', content: 'old' }] },
      })
      await until(() => shown().at(-1)?.references?.length === 1)
      stream.send({ answer: 'One two', reference: { chunks: [] } })
      await until(() => shown().at(-1)?.content === 'One two')
      expect(shown().at(-1)?.references).toHaveLength(1)
      stream.send({ answer: 'Final', final: true, reference: {} })
      stream.send(true)
      await task
    })
    expect(preview.status).toBe('completed')
    expect(drawn().messages.at(-1)).toMatchObject({
      content: 'Final',
      runPhase: 'completed',
      references: [],
    })
  })

  it('draws the text that arrived before a stop with it, and nothing after', async () => {
    await receive('Part')
    expect(drawn().messages.at(-1)?.content).toBe('')

    await act(async () => preview.handleStopOutput())
    expect(preview.status).toBe('interrupted')
    expect(drawn().messages.at(-1)).toMatchObject({
      content: 'Part',
      runPhase: 'locallyStopped',
    })
    expect(frames.size).toBe(0)

    // A frame that was already on its way when the reader stopped.
    await act(async () => {
      try {
        stream.send({ answer: 'Part and more' })
      } catch {
        // The stop closed the reply first.
      }
      await task
    })
    await act(async () => runFrame())
    expect(shown().at(-1)?.content).toBe('Part')
    expect(drawn().messages.at(-1)?.content).toBe('Part')
    expect(preview.status).toBe('interrupted')
  })

  it.each(['', 'Part'])(
    'settles a server error on an open stream with partial answer %j',
    async (partial) => {
      if (partial) await receive(partial)
      const signal = vi.mocked(conversationAPI.completion).mock.calls[0][1]
        ?.signal
      await act(async () => {
        stream.send(
          { answer: 'Private failure', reference: { chunks: [] } },
          500,
        )
        await until(() => Boolean(signal?.aborted))
        await task
      })
      const expected = partial ? 'interrupted' : 'failed'
      expect(preview.status).toBe(expected)
      expect(preview.isStreaming).toBe(false)
      expect(preview.runDetails?.status).toBe(expected)
      expect(drawn().messages.at(-1)).toMatchObject({
        content: partial,
        runPhase: expected,
      })
      await act(async () => preview.handleStopOutput())
      expect(drawn().messages.at(-1)?.runPhase).toBe(expected)
      expect(frames.size).toBe(0)
    },
  )

  it('draws a failure with the text before it at once', async () => {
    await receive('Part')
    await act(async () => {
      stream.send({ answer: '**ERROR**: SERVER_ERROR - upstream' })
      stream.send(true)
      stream.end()
      await task
    })
    expect(preview.status).toBe('interrupted')
    expect(drawn().messages.at(-1)?.content).toBe('Part')
    expect(frames.size).toBe(0)
  })
})
