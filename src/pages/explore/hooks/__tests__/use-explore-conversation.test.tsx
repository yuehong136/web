import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conversationAPI, type ConversationSession } from '@/api/conversation'
import type { UploadedFileInfo } from '@/config/chat'
import { useTranscript } from '@/lib/chat/transcript-store'
import { useExploreConversation } from '../use-explore-conversation'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

describe('Explore conversation ownership', () => {
  let root: Root
  let container: HTMLDivElement
  let client: QueryClient
  let session: ReturnType<typeof useExploreConversation>
  /** The latest messages, including a streamed write not drawn yet. */
  const shown = () => session.transcript.getMessages()

  function Probe() {
    session = useExploreConversation()
    const drawn = useTranscript(session.transcript, (state) => state.messages)
    return <>{drawn.map((message) => message.content).join('|')}</>
  }

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.append(container)
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    root = createRoot(container)
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>,
      )
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    client.clear()
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each(['success', 'failure'] as const)(
    'ignores a late history %s after selecting another session',
    async (outcome) => {
      const old = deferred<ConversationSession>()
      vi.spyOn(conversationAPI, 'getConversationDetail').mockImplementation(
        (_dialogId, id) =>
          id === 'A'
            ? old.promise
            : Promise.resolve({
                id: 'B',
                messages: [
                  { id: 'same-id', role: 'user', content: 'B', files: [] },
                ],
                reference: [],
              }),
      )
      let pending: Promise<void>
      await act(async () => {
        pending = session.fetchConversationDetail('app', 'A')
      })
      await act(async () => {
        await session.fetchConversationDetail('app', 'B')
      })
      await act(async () => {
        if (outcome === 'success')
          old.resolve({
            id: 'A',
            messages: [
              {
                id: 'same-id',
                role: 'user',
                content: 'A',
                files: [{ id: 'private-A' } as UploadedFileInfo],
              },
            ],
            reference: [],
          })
        else old.reject(new Error('old failure'))
        await pending
      })
      expect(container.textContent).toBe('B')
      expect(session.activeConversationKey).toBe('B')
      expect(session.selectedConversationDetail?.id).toBe('B')
      expect(shown()[0].files).toEqual([])
      expect(session.isLoadingConversation).toBe(false)
    },
  )

  it('invalidates pending creation/stream callbacks and aborts on switching', async () => {
    const isCurrent = session.captureSession()
    const controller = session.createController()
    await act(async () => {
      session.setIsStreaming(true)
      session.resetConversation('B')
    })
    expect(controller.signal.aborted).toBe(true)
    expect(isCurrent()).toBe(false)
    expect(session.isStreaming).toBe(false)
    expect(session.selectedConversationDetail).toBeNull()
  })

  it('invalidates stopped stream callbacks before a new send in the same session', async () => {
    const stopped = session.captureSession()
    const controller = session.createController()
    await act(async () => session.abortChat())
    const next = session.captureSession()
    expect(stopped()).toBe(false)
    expect(next()).toBe(true)
    expect(controller.signal.aborted).toBe(true)
  })

  it('restores persisted attachment descriptors and rejects a mismatched response ID', async () => {
    const file = {
      id: 'file-A',
      name: 'a.md',
      extension: 'md',
      mime_type: 'text/markdown',
      size: 0,
      created_at: 1,
    }
    const get = vi.spyOn(conversationAPI, 'getConversationDetail')
    get.mockResolvedValueOnce({
      id: 'A',
      messages: [{ role: 'user', content: 'Q1', files: [file] }],
      reference: [],
    })
    await act(async () => {
      await session.fetchConversationDetail('app', 'A')
    })
    expect(get).toHaveBeenLastCalledWith('app', 'A')
    expect(shown()[0].files).toEqual([file])
    get.mockResolvedValueOnce({
      id: 'A',
      messages: [{ role: 'user', content: 'private A', files: [file] }],
      reference: [],
    })
    await act(async () => {
      await session.fetchConversationDetail('app', 'B')
    })
    expect(shown()).toEqual([])
    expect(session.selectedConversationDetail).toBeNull()
  })

  it('aborts its own connection and invalidates callbacks on unmount', async () => {
    const isCurrent = session.captureSession()
    const controller = session.createController()
    await act(async () => root.unmount())
    expect(controller.signal.aborted).toBe(true)
    expect(isCurrent()).toBe(false)
  })

  it('keeps streamed text at once, draws it with the next frame, and draws an outcome at once', async () => {
    let run!: NonNullable<ReturnType<typeof session.beginRun>>
    await act(async () => {
      run = session.beginRun('a1')!
      session.transcript.setMessages([
        { id: 'q1', role: 'user', content: 'Question' },
        { id: 'a1', role: 'assistant', content: '', runPhase: 'running' },
      ])
    })
    const drawn = () => session.transcript.shown.getState()
    const before = drawn()

    await act(async () => run.update({ content: 'Part', runPhase: 'running' }))
    expect(shown()[1].content).toBe('Part')
    // No frame has passed: the interface still has what it drew last.
    expect(drawn()).toBe(before)

    await act(async () =>
      run.update({ content: 'Part two', runPhase: 'completed' }),
    )
    expect(drawn().messages[1]).toMatchObject({
      content: 'Part two',
      runPhase: 'completed',
    })
    // The question is the same object: its row has nothing to render.
    expect(drawn().messages[0]).toBe(before.messages[0])
    expect(drawn().ids).toBe(before.ids)
  })
})
