import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { useAgentRuntimeWorkbench } from '../hooks/use-agent-runtime-workbench'
import { usePipelineWorkbench } from '../../pipeline-workbench/hooks/use-pipeline-workbench'
import { AgentRuntimeStatus, RuntimeWorkbenchView } from '../types'
import {
  PipelineRuntimeStatus,
  PipelineWorkbenchView,
} from '../../pipeline-workbench/types'

const mocks = vi.hoisted(() => ({
  runAgent: vi.fn(),
  runPipeline: vi.fn(),
  cancelTask: vi.fn(),
  cancelDataflow: vi.fn(),
  fetchTrace: vi.fn(),
  saveGraph: vi.fn(),
  refetch: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}))
vi.mock('@/api/agent', () => ({ agentAPI: mocks }))
vi.mock('@/lib/toast', () => ({ toast: mocks }))
vi.mock('@/hooks/use-agent-request', async (original) => ({
  ...(await original<typeof import('@/hooks/use-agent-request')>()),
  useFetchAgent: () => ({ agent: { title: 'test' } }),
  useFetchAgentSessions: () => ({
    data: { sessions: [] },
    refetch: mocks.refetch,
  }),
}))
vi.mock('../../../hooks/use-save-graph', () => ({
  useSaveGraph: () => ({ saveGraph: mocks.saveGraph, loading: false }),
}))
vi.mock('../../../hooks/use-get-begin-query', () => ({
  useGetBeginNodeDataInputs: () => [],
  useIsTaskMode: () => false,
}))
const autoRead = vi.hoisted(() => ({ prepare: vi.fn(), read: vi.fn() }))
vi.mock('@/lib/auto-read', () => ({ prepareAutoRead: autoRead.prepare }))
const flow = vi.hoisted(() => ({ nodes: [] as unknown[] }))
vi.mock('../../../store', () => {
  const state = {
    getNode: () => ({ data: { form: { inputs: {} } } }),
    findNodeByName: () => ({}),
    updateNodeForm: () => {},
  }
  const useGraphStore = (selector: (state: unknown) => unknown) =>
    selector(state)
  return {
    default: Object.assign(useGraphStore, {
      getState: () => ({ ...state, nodes: flow.nodes }),
    }),
  }
})
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}
function stream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const cancel = vi.fn()
  return {
    cancel,
    response: new Response(
      new ReadableStream<Uint8Array>({
        cancel,
        start(value) {
          controller = value
        },
      }),
      { headers: { 'Content-Type': 'text/event-stream' } },
    ),
    emit(value: unknown) {
      controller.enqueue(
        new TextEncoder().encode(`data: ${JSON.stringify(value)}\n\n`),
      )
    },
    end() {
      if (!cancel.mock.calls.length) controller.close()
    },
  }
}
const cleanups: Array<() => Promise<void>> = []
beforeEach(async () => {
  Object.values(mocks).forEach((mock) => mock.mockReset())
  flow.nodes = []
  autoRead.read.mockReset()
  autoRead.prepare.mockReset().mockReturnValue({ read: autoRead.read })
  mocks.saveGraph.mockResolvedValue(true)
  mocks.cancelDataflow.mockResolvedValue(true)
  mocks.fetchTrace.mockResolvedValue([])
  await setProductLanguage('en-US')
})
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup()
})
async function mountWorkbench(pipeline = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let canvasId = 'canvas-A'
  let runtime!: ReturnType<typeof useAgentRuntimeWorkbench>
  let dataflow!: ReturnType<typeof usePipelineWorkbench>
  let renders = 0
  function Agent() {
    renders += 1
    runtime = useAgentRuntimeWorkbench({
      canvasId,
      currentView: RuntimeWorkbenchView.CONVERSATION,
      onViewChange: () => {},
    })
    return null
  }
  function Pipeline() {
    dataflow = usePipelineWorkbench({
      canvasId,
      currentView: PipelineWorkbenchView.LOG,
      onViewChange: () => {},
    })
    return null
  }
  async function render() {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={client}>
            {pipeline ? <Pipeline /> : <Agent />}
          </QueryClientProvider>
        </MemoryRouter>,
      ),
    )
  }
  await render()
  cleanups.push(async () => {
    await act(async () => root.unmount())
    client.clear()
    container.remove()
  })
  return {
    get runtime() {
      return runtime
    },
    get pipeline() {
      return dataflow
    },
    /** How often the hook's host (the canvas, in the editor) rendered. */
    get renders() {
      return renders
    },
    async select(id: string) {
      canvasId = id
      await render()
    },
    async start() {
      let pending!: Promise<void>
      await act(async () => {
        pending = pipeline
          ? dataflow.handleRun([])
          : runtime.handleSendMessage({ content: 'question' })
        await Promise.resolve()
      })
      return { pending }
    },
  }
}

it('runtime clears the previous task ID before frames; stop never cancels the previous run', async () => {
  const hook = await mountWorkbench()
  const old = stream()
  mocks.runAgent.mockResolvedValueOnce(old.response)
  const first = await hook.start()
  await act(async () => {
    old.emit({
      event: 'node_started',
      task_id: 'old-task',
      message_id: 'old-message',
      data: { component_id: 'begin' },
    })
    old.end()
    await first.pending
  })
  expect(hook.runtime.latestTaskId).toBe('old-task')
  const current = stream()
  mocks.runAgent.mockResolvedValueOnce(current.response)
  const next = await hook.start()
  expect(hook.runtime.latestTaskId).toBe('')
  expect(hook.runtime.logEvents).toEqual([])
  expect(hook.runtime.startButNotFinishedNodeIds).toEqual([])
  await act(async () => hook.runtime.handleStop())
  expect(mocks.cancelTask).not.toHaveBeenCalled()
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.STOPPED)
  await act(async () => next.pending)
  expect(current.cancel).toHaveBeenCalledTimes(1)
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.STOPPED)
})

it.each([
  ['a Message is set to', true, true, 1],
  ['the Message that answered is not set to', true, false, 0],
  ['no Message is set to', false, true, 0],
])('reads the answer aloud where %s', async (_, asks, plays, times) => {
  flow.nodes = [{ data: {} }, { data: { form: { auto_play: asks } } }]
  const hook = await mountWorkbench()
  const body = stream()
  mocks.runAgent.mockResolvedValueOnce(body.response)
  const run = await hook.start()
  expect(autoRead.prepare).toHaveBeenCalledTimes(asks ? 1 : 0)
  await act(async () => {
    body.emit({ event: 'message', data: { content: 'answer' } })
    body.emit({
      event: 'message_end',
      data: plays ? { auto_play: true } : {},
    })
    body.end()
    await run.pending
  })
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.SUCCESS)
  expect(autoRead.read).toHaveBeenCalledTimes(times)
  if (times)
    expect(autoRead.read).toHaveBeenCalledWith(
      hook.runtime.rows.getMessages().at(-1)!.id,
    )
})

it('completed runtime wins over stop, while pipeline stop before the response only detaches', async () => {
  const agent = await mountWorkbench()
  const body = stream()
  mocks.runAgent.mockResolvedValueOnce(body.response)
  const run = await agent.start()
  await act(async () => {
    body.emit({ event: 'message_end', task_id: 'completed-task', data: {} })
    body.end()
    await run.pending
    await agent.runtime.handleStop()
  })
  expect(agent.runtime.status).toBe(AgentRuntimeStatus.SUCCESS)
  expect(mocks.cancelTask).not.toHaveBeenCalled()
  const pipeline = await mountWorkbench(true)
  const response = deferred<Response>()
  mocks.runPipeline.mockReturnValueOnce(response.promise)
  const queued = await pipeline.start()
  await act(async () => pipeline.pipeline.handleCancel())
  expect(pipeline.pipeline.status).toBe(PipelineRuntimeStatus.STOPPED)
  expect(mocks.cancelDataflow).not.toHaveBeenCalled()
  await act(async () => {
    response.resolve(
      Response.json({
        retcode: 0,
        retmsg: 'success',
        data: { message_id: 'late-queue-task' },
      }),
    )
    await queued.pending
  })
  expect(pipeline.pipeline.lastTaskId).toBeUndefined()
  expect(pipeline.pipeline.status).toBe(PipelineRuntimeStatus.STOPPED)
})

it('does not poll or cancel an unconfirmed task after an invalid pipeline acknowledgement', async () => {
  const hook = await mountWorkbench(true)
  mocks.runPipeline.mockResolvedValueOnce(
    Response.json({ code: 0, data: { message_id: 'untrusted' } }),
  )
  const run = await hook.start()
  await act(async () => run.pending)
  expect(hook.pipeline.status).toBe(PipelineRuntimeStatus.ERROR)
  expect(hook.pipeline.lastTaskId).toBeUndefined()
  expect(mocks.runPipeline).toHaveBeenCalledTimes(1)
  expect(mocks.runAgent).not.toHaveBeenCalled()
  expect(mocks.fetchTrace).not.toHaveBeenCalled()
  await act(async () => hook.pipeline.handleCancel())
  expect(mocks.cancelDataflow).not.toHaveBeenCalled()
})

it.each(['runtime', 'pipeline'] as const)(
  '%s detaches the run and sends a task cancellation only for a pipeline',
  async (kind) => {
    const pipeline = kind === 'pipeline'
    const hook = await mountWorkbench(pipeline)
    const body = stream()
    ;(pipeline ? mocks.runPipeline : mocks.runAgent).mockResolvedValueOnce(
      pipeline
        ? Response.json({
            retcode: 0,
            retmsg: 'success',
            data: { message_id: 'queue-task' },
          })
        : body.response,
    )
    const run = await hook.start()
    if (pipeline) await act(async () => run.pending)
    else
      await act(async () =>
        body.emit({
          event: 'message',
          task_id: 'sse-task',
          message_id: 'different-message',
          data: { content: 'prefix' },
        }),
      )
    mocks.cancelDataflow.mockRejectedValue(
      new Error('private provider/redis details'),
    )
    const stop = () =>
      pipeline ? hook.pipeline.handleCancel() : hook.runtime.handleStop()
    await act(async () => {
      await stop()
      await stop()
    })
    expect(mocks.cancelTask).not.toHaveBeenCalled()
    if (pipeline) {
      expect(mocks.cancelDataflow).toHaveBeenCalledExactlyOnceWith('queue-task')
      expect(hook.pipeline.lastError).toBe(
        'Stopped receiving output. The cancellation request failed. Try again later.',
      )
      expect(mocks.error).toHaveBeenCalledExactlyOnceWith(
        'Stopped receiving output. The cancellation request failed. Try again later.',
      )
    } else {
      expect(mocks.cancelDataflow).not.toHaveBeenCalled()
      expect(hook.runtime.lastError).toBe(
        'Stopped receiving output for this run.',
      )
      expect(mocks.error).not.toHaveBeenCalled()
      await act(async () => {
        body.end()
        await run.pending
      })
      // The part that arrived stays in the conversation, marked as stopped.
      expect(hook.runtime.rows.getMessages().at(-1)).toMatchObject({
        content: 'prefix',
        isStreaming: false,
        locallyStopped: true,
      })
    }
  },
)

it.each(['runtime', 'pipeline'] as const)(
  '%s late responses cannot change a new run, reset or canvas',
  async (kind) => {
    for (const outcome of ['resolve', 'reject'] as const)
      for (const change of ['new', 'reset', 'canvas'] as const) {
        const pipeline = kind === 'pipeline'
        const hook = await mountWorkbench(pipeline)
        const old = stream()
        ;(pipeline ? mocks.runPipeline : mocks.runAgent).mockResolvedValueOnce(
          pipeline
            ? Response.json({
                retcode: 0,
                retmsg: 'success',
                data: { message_id: 'old-task' },
              })
            : old.response,
        )
        const run = await hook.start()
        if (pipeline) await act(async () => run.pending)
        else
          await act(async () =>
            old.emit({
              event: 'message',
              task_id: 'old-task',
              data: { content: 'old' },
            }),
          )
        const ack = deferred<boolean>()
        if (pipeline) mocks.cancelDataflow.mockReturnValueOnce(ack.promise)
        let stopped!: Promise<void>
        await act(async () => {
          stopped = pipeline
            ? hook.pipeline.handleCancel()
            : hook.runtime.handleStop()
          await Promise.resolve()
        })
        let next: Awaited<ReturnType<typeof hook.start>> | undefined
        const current = stream()
        if (change === 'new') {
          ;(pipeline
            ? mocks.runPipeline
            : mocks.runAgent
          ).mockResolvedValueOnce(
            pipeline
              ? Response.json({
                  retcode: 0,
                  retmsg: 'success',
                  data: { message_id: 'new-task' },
                })
              : current.response,
          )
          next = await hook.start()
          if (pipeline) await act(async () => next!.pending)
        }
        if (change === 'reset')
          await act(async () =>
            pipeline ? hook.pipeline.handleReset() : hook.runtime.handleReset(),
          )
        if (change === 'canvas') await hook.select('canvas-B')
        mocks.error.mockClear()
        const status = pipeline ? hook.pipeline.status : hook.runtime.status
        const error = pipeline
          ? hook.pipeline.lastError
          : hook.runtime.lastError
        await act(async () => {
          if (pipeline) {
            if (outcome === 'resolve') ack.resolve(true)
            else ack.reject(new Error('private late'))
          } else expect(mocks.cancelTask).not.toHaveBeenCalled()
          await stopped
          if (!pipeline) {
            old.end()
            await run.pending
          }
        })
        expect(pipeline ? hook.pipeline.status : hook.runtime.status).toBe(
          status,
        )
        expect(
          pipeline ? hook.pipeline.lastError : hook.runtime.lastError,
        ).toBe(error)
        expect(mocks.error).not.toHaveBeenCalled()
        if (next && !pipeline)
          await act(async () => {
            current.end()
            await next!.pending
          })
      }
  },
)

it.each(['en-US', 'zh-CN'] as const)(
  'editor shows delegation refusal safely in %s',
  async (language) => {
    await setProductLanguage(language)
    const hook = await mountWorkbench()
    mocks.runAgent.mockResolvedValueOnce(
      Response.json(
        {
          retcode: 104,
          data: false,
          error_code: 'context_required',
          retmsg: 'private origin detail',
        },
        { status: 403 },
      ),
    )
    const run = await hook.start()
    await act(async () => run.pending)
    expect(hook.runtime.lastError).toBe(
      language === 'en-US'
        ? 'This session has no verified execution source. Start a new session to use delegated tools.'
        : '本会话缺少已验证的执行来源，请新建会话使用委托工具。',
    )
    expect(hook.runtime.status).toBe(AgentRuntimeStatus.ERROR)
  },
)

it('studio splits an answer and pause prompt and resumes under the trusted draft session', async () => {
  const hook = await mountWorkbench()
  const body = stream()
  mocks.runAgent.mockResolvedValueOnce(body.response)
  const first = await hook.start()
  await act(async () => {
    body.emit({
      event: 'message',
      session_id: 'paused-session',
      message_id: 'message-wait',
      data: { content: 'Completed answer' },
    })
    body.emit({ event: 'message_end', message_id: 'message-wait', data: {} })
    body.emit({
      event: 'user_inputs',
      message_id: 'message-wait',
      data: {
        tips: 'Continue?',
        inputs: {
          count: { type: 'number', value: 0 },
          approved: { type: 'boolean', value: false },
        },
      },
    })
    body.end()
    await first.pending
  })
  expect(hook.runtime.rows.getMessages().at(-2)?.content).toBe(
    'Completed answer',
  )
  const prompt = hook.runtime.rows.getMessages().at(-1)!
  expect(prompt.sourceMessageId).toBeTruthy()
  expect(prompt.messageId).toBe('message-wait')
  expect(prompt.awaitingInputs?.[1]?.value).toBe(false)
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.WAITING_INPUT)
  expect(
    hook.runtime.logEvents.some((event) => event.event === 'user_inputs'),
  ).toBe(true)
  mocks.runAgent.mockResolvedValueOnce(
    new Response('data:{"event":"message_end","data":{}}\n\n', {
      headers: { 'Content-Type': 'text/event-stream' },
    }),
  )
  await act(async () =>
    hook.runtime.handleSubmitAwaitingInputs(prompt.id, prompt.awaitingInputs!),
  )
  expect(mocks.runAgent.mock.calls[1]?.[0]).toMatchObject({
    id: 'canvas-A',
    mode: 'draft',
    session_id: 'paused-session',
    inputs: { count: { value: 0 }, approved: { value: false } },
  })
  expect(
    hook.runtime.rows
      .getMessages()
      .some((message) => message.awaitingInputs?.length),
  ).toBe(false)
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.SUCCESS)
})

it('streamed text renders its own row and not the canvas that hosts the run', async () => {
  const hook = await mountWorkbench()
  const body = stream()
  mocks.runAgent.mockResolvedValueOnce(body.response)
  const run = await hook.start()
  await act(async () => {
    body.emit({
      event: 'message',
      session_id: 'session',
      message_id: 'message',
      task_id: 'task',
      data: { content: 'One' },
    })
    await Promise.resolve()
  })
  const chunk = (content: string) =>
    act(async () => {
      body.emit({
        event: 'message',
        session_id: 'session',
        message_id: 'message',
        task_id: 'task',
        data: { content },
      })
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  // React may render once more before it settles on unchanged state.
  await chunk(' two')
  const settled = hook.renders
  for (const content of [' three', ' four', ' five', ' six'])
    await chunk(content)
  expect(hook.runtime.rows.getMessages().at(-1)?.content).toBe(
    'One two three four five six',
  )
  expect(hook.renders).toBe(settled)
  await act(async () => {
    body.emit({ event: 'message_end', data: {} })
    body.end()
    await run.pending
  })
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.SUCCESS)
})

it.each([
  ['data: [DONE]', AgentRuntimeStatus.SUCCESS],
  ['data: data: [DONE]', AgentRuntimeStatus.SUCCESS],
  ['data: {"event":"workflow_finished","data":{}}', AgentRuntimeStatus.SUCCESS],
  [
    'data: {"event":"error","code":500,"message":"Task has been canceled","data":false}',
    AgentRuntimeStatus.STOPPED,
  ],
  [
    'data: {"event":"workflow_finished","data":{"outputs":"Task has been canceled"}}\n\ndata: [DONE]',
    AgentRuntimeStatus.STOPPED,
  ],
  [
    'data: {"event":"user_inputs","data":{"inputs":{"ok":{"value":false}}}}',
    AgentRuntimeStatus.WAITING_INPUT,
  ],
  [
    'data: {"event":"error","data":{}}\n\ndata: [DONE]',
    AgentRuntimeStatus.ERROR,
  ],
  [
    'data: {"event":"workflow_finished","data":{"outputs":{"_ERROR":"Run error"}}}\n\ndata: [DONE]',
    AgentRuntimeStatus.ERROR,
  ],
  ['', AgentRuntimeStatus.INTERRUPTED],
] as const)(
  'settles actual editor output with %s as %s',
  async (end, expected) => {
    const hook = await mountWorkbench()
    mocks.runAgent.mockResolvedValueOnce(
      new Response(
        'data: {"event":"message","data":{"content":"Partial answer"}}\n\n' +
          end +
          '\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } },
      ),
    )
    const run = await hook.start()
    await act(async () => run.pending)
    expect(hook.runtime.status).toBe(expected)
    const row = hook.runtime.rows
      .getMessages()
      .find((message) => message.role === 'assistant')
    expect(row?.content).toBe('Partial answer')
    expect(row?.isStreaming).toBe(false)
    if (expected === AgentRuntimeStatus.INTERRUPTED) {
      expect(row?.error).toMatch(/before completion was confirmed/)
      expect(hook.runtime.lastError).toBe(row?.error)
    }
    if (expected === AgentRuntimeStatus.STOPPED) {
      expect(row?.error).toBeUndefined()
      expect(hook.runtime.lastError).toBe('Stopped')
    }
    expect(mocks.runAgent).toHaveBeenCalledTimes(1)
    expect(mocks.cancelTask).not.toHaveBeenCalled()
  },
)

it('does not claim an unsent draft on failed graph save, and ignores duplicate sends during preparation', async () => {
  const hook = await mountWorkbench()
  const pending = deferred<boolean>()
  const accepted = vi.fn()
  mocks.saveGraph.mockReturnValueOnce(pending.promise)
  await act(async () => {
    const first = hook.runtime.handleSendMessage({ content: 'draft' }, accepted)
    await hook.runtime.handleSendMessage({ content: 'duplicate' }, accepted)
    pending.resolve(false)
    await first
  })
  expect(mocks.saveGraph).toHaveBeenCalledTimes(1)
  expect(mocks.runAgent).not.toHaveBeenCalled()
  expect(accepted).not.toHaveBeenCalled()
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.ERROR)
  expect(hook.runtime.lastError).toMatch(/save the draft/)
  expect(hook.runtime.rows.getMessages()).toEqual([])
})

it('does not let a stale Begin save switch a stopped workbench back to idle', async () => {
  const hook = await mountWorkbench()
  const pending = deferred<boolean>()
  mocks.saveGraph.mockReturnValueOnce(pending.promise)
  await act(async () => {
    const preparing = hook.runtime.handleRun([])
    await hook.runtime.handleStop()
    pending.resolve(true)
    await preparing
  })
  expect(mocks.cancelTask).not.toHaveBeenCalled()
  expect(mocks.runAgent).not.toHaveBeenCalled()
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.STOPPED)
  expect(mocks.success).not.toHaveBeenCalled()
})

it('keeps the previous answer when updating Begin inputs or failing to save them', async () => {
  const hook = await mountWorkbench()
  mocks.runAgent.mockResolvedValueOnce(
    new Response(
      'data: {"event":"message","data":{"content":"Earlier answer"}}\n\ndata: [DONE]\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } },
    ),
  )
  const first = await hook.start()
  await act(async () => first.pending)
  await act(async () => hook.runtime.handleRun([]))
  expect(hook.runtime.rows.getMessages().at(-1)?.content).toBe('Earlier answer')
  mocks.saveGraph.mockResolvedValueOnce(false)
  await act(async () => hook.runtime.handleRun([]))
  expect(hook.runtime.status).toBe(AgentRuntimeStatus.ERROR)
  expect(hook.runtime.rows.getMessages().at(-1)?.content).toBe('Earlier answer')
  expect(mocks.runAgent).toHaveBeenCalledTimes(1)
})
