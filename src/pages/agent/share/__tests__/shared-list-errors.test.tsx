import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { agentAPI } from '@/api/agent'
import enAgent from '@/locales/en-US/agent'
import zhAgent from '@/locales/zh-CN/agent'
import { useTranscript } from '@/lib/chat/transcript-store'
import type { RuntimeRows } from '../../features/runtime-workbench/runtime-transcript'
import { AgentRuntimeStatus } from '../../features/runtime-workbench/types'
import { useSharedAgentRunner } from '../use-shared-agent-runner'

let root: Root
let container: HTMLDivElement
let runner: ReturnType<typeof useSharedAgentRunner>
let currentAgentId = 'list-agent'
const buildInputs = () => ({})
const i18n = createInstance()
function Thread({ rows }: { rows: RuntimeRows }) {
  return useTranscript(rows, (state) => state.messages)
    .map((message) => message.content)
    .join('')
}
function Harness() {
  const currentRunner = useSharedAgentRunner({
    agentId: currentAgentId,
    betaToken: 'fixture',
    release: true,
    userId: 'visitor',
    buildInputs,
  })
  useLayoutEffect(() => {
    runner = currentRunner
  }, [currentRunner])
  return (
    <div>
      {currentRunner.lastError}
      <Thread rows={currentRunner.rows} />
    </div>
  )
}
beforeEach(async () => {
  currentAgentId = 'list-agent'
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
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
async function mount(language = 'en-US') {
  await i18n.init({
    lng: language,
    resources: {
      'en-US': { translation: enAgent },
      'zh-CN': { translation: zhAgent },
    },
  })
  await act(async () =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <Harness />
      </I18nextProvider>,
    ),
  )
}
function response(frames: unknown[], legacy = false) {
  const prefix = legacy ? 'data: data:' : 'data:'
  return new Response(
    'data:   \n\n' +
      frames.map((frame) => `${prefix}${JSON.stringify(frame)}\n\n`).join('') +
      (legacy
        ? 'data: data: [DONE]\n\ndata: {"event":"message","data":{"content":"unexpected late frame"}}\n\n'
        : ''),
    { headers: { 'Content-Type': 'text/event-stream' } },
  )
}
for (const frame of [
  { code: 100, message: 'private strict range error', data: false },
  {
    event: 'error',
    message_id: 'answer',
    session_id: 'list-session',
    data: { error: 'private strict range error' },
  },
  {
    event: 'workflow_finished',
    message_id: 'answer',
    data: { outputs: { _ERROR: 'private strict range error' } },
  },
]) {
  it.each(['en-US', 'zh-CN'])(
    `share consumes list failure ${JSON.stringify(frame)} safely in %s`,
    async (language) => {
      await mount(language)
      vi.spyOn(agentAPI, 'runExternalAgent').mockResolvedValue(
        response([frame]),
      )
      await act(async () => runner.submit({ query: 'list', values: {} }))
      const expected = (language === 'en-US' ? enAgent : zhAgent).agent.runtime
        .runFailed
      expect(runner.lastError).toBe(expected)
      expect(runner.status).toBe(AgentRuntimeStatus.ERROR)
      expect(runner.rows.getMessages().at(-1)?.error).toBe(expected)
      expect(runner.rows.getMessages().at(-1)?.content).toBe(expected)
      expect(runner.isRunning).toBe(false)
      expect(JSON.stringify(runner.rows.getMessages())).not.toContain('private')
      expect(container.textContent).not.toContain('private')
    },
  )
}
it('lenient empty list is a successful result', async () => {
  await mount()
  vi.spyOn(agentAPI, 'runExternalAgent').mockResolvedValue(
    response([
      { event: 'message', session_id: 'list-session', data: { content: '[]' } },
      { event: 'message_end', session_id: 'list-session', data: {} },
    ]),
  )
  await act(async () => runner.submit({ query: 'zero', values: {} }))
  expect(runner.rows.getMessages().at(-1)?.content).toBe('[]')
  expect(runner.rows.getMessages().at(-1)?.error).toBeUndefined()
  expect(runner.lastError).toBeUndefined()
  expect(runner.status).toBe(AgentRuntimeStatus.SUCCESS)
})
it('HTTP failure keeps private error text out of share feedback', async () => {
  await mount()
  vi.spyOn(agentAPI, 'runExternalAgent').mockRejectedValue(
    new Error('private server error'),
  )
  await act(async () => runner.submit({ query: 'list', values: {} }))
  expect(runner.lastError).toBe(enAgent.agent.runtime.runFailed)
  expect(container.textContent).not.toContain('private')
})

it('does not attribute a generic 503 to delegation', async () => {
  await mount()
  vi.spyOn(agentAPI, 'runExternalAgent').mockResolvedValue(
    Response.json({ retmsg: 'private server failure' }, { status: 503 }),
  )
  await act(async () => runner.submit({ query: 'tool', values: {} }))
  expect(runner.lastError).toBe(enAgent.agent.runtime.runFailed)
  expect(container.textContent).not.toContain('private')
})

it.each(['en-US', 'zh-CN'])(
  'share shows fixed delegation feedback in %s',
  async (language) => {
    await mount(language)
    vi.spyOn(agentAPI, 'runExternalAgent').mockResolvedValue(
      Response.json(
        {
          retcode: 104,
          data: false,
          error_code: 'token_issuance_failed',
          retmsg: 'private issuer failure',
        },
        { status: 503 },
      ),
    )
    await act(async () => runner.submit({ query: 'tool', values: {} }))
    const expected = (language === 'en-US' ? enAgent : zhAgent).agent.runtime
      .authorization.serviceUnavailable
    expect(runner.lastError).toBe(expected)
    expect(runner.isRunning).toBe(false)
    expect(container.textContent).not.toContain('private')
  },
)

it('splits two committed pause rounds, resumes with trusted scope and ignores old frames after reset', async () => {
  await mount()
  const spy = vi.spyOn(agentAPI, 'runExternalAgent')
  const inputs = {
    count: { type: 'number', value: 0 },
    approved: { type: 'boolean', value: false },
  }
  for (const round of [1, 2]) {
    spy.mockResolvedValueOnce(
      response(
        [
          {
            event: 'message',
            session_id: 'session',
            message_id: `source-${round}-wait`,
            data: { content: `Answer ${round}` },
          },
          {
            event: 'message_end',
            session_id: 'session',
            message_id: `source-${round}-wait`,
            data: {
              attachment: [{ name: 'report.txt' }],
              reference: { chunks: [] },
            },
          },
          {
            event: 'user_inputs',
            session_id: 'session',
            message_id: `source-${round}-wait`,
            data: { inputs, tips: `Prompt ${round}` },
          },
        ],
        round === 2,
      ),
    )
    await act(async () =>
      runner.submit({
        query: round === 1 ? 'begin' : '',
        values: {},
        inputPayload: inputs,
      }),
    )
    const prompt = runner.rows.getMessages().at(-1)!
    const answer = runner.rows.getMessages().at(-2)!
    expect(answer.content).toBe(`Answer ${round}`)
    expect(answer.awaitingInputs).toBeUndefined()
    expect(answer.files?.[0]?.name).toBe('report.txt')
    expect(prompt.content).toBe('')
    expect(runner.status).toBe(AgentRuntimeStatus.WAITING_INPUT)
    expect(prompt.tips).toBe(`Prompt ${round}`)
    expect(prompt.messageId).toBe(`source-${round}-wait`)
    expect(prompt.awaitingInputs?.[0]?.value).toBe(0)
    expect(
      runner.rows
        .getMessages()
        .map(({ content }) => content)
        .join(' '),
    ).not.toContain('unexpected late frame')
    await act(async () => runner.clearAwaitingInputs(prompt.id))
    expect(runner.rows.getMessages().at(-1)?.awaitingInputs).toBeUndefined()
  }
  expect(spy.mock.calls[1]?.[0]).toMatchObject({
    id: 'list-agent',
    session_id: 'session',
    mode: 'published',
    user_id: 'visitor',
    inputs,
  })
  const cancel = vi.fn()
  spy.mockResolvedValueOnce(
    new Response(new ReadableStream({ cancel }), {
      headers: { 'Content-Type': 'text/event-stream' },
    }),
  )
  let pending!: Promise<void>
  await act(async () => {
    pending = runner.submit({ query: 'old', values: {} })
  })
  await act(async () => runner.reset())
  await pending
  expect(cancel).toHaveBeenCalledOnce()
  expect(runner.status).toBe(AgentRuntimeStatus.IDLE)
  expect(runner.rows.getMessages()).toEqual([])
  expect(runner.sessionId).toBeNull()
  expect(runner.isRunning).toBe(false)
})

it('changing shared agent scope rejects the old response and permits the new session', async () => {
  await mount()
  let resolve!: (response: Response) => void
  const spy = vi.spyOn(agentAPI, 'runExternalAgent').mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  let pending!: Promise<void>
  await act(async () => {
    pending = runner.submit({ query: 'old scope', values: {} })
    await Promise.resolve()
  })
  currentAgentId = 'new-agent'
  await mount()
  expect(runner.isRunning).toBe(false)
  await act(async () => {
    resolve(
      response([
        {
          event: 'user_inputs',
          session_id: 'old-session',
          data: { inputs: { x: { type: 'line' } } },
        },
      ]),
    )
    await pending
  })
  expect(runner.rows.getMessages()).toEqual([])
  expect(runner.sessionId).toBeNull()
  spy.mockResolvedValueOnce(
    response([
      { event: 'message', session_id: 'new-session', data: { content: 'New' } },
      { event: 'message_end', data: {} },
    ]),
  )
  await act(async () => runner.submit({ query: 'new scope', values: {} }))
  expect(spy.mock.calls[1]?.[0]).toMatchObject({
    id: 'new-agent',
    session_id: null,
  })
  expect(runner.rows.getMessages().at(-1)?.content).toBe('New')
})

it('keeps a partial answer unconfirmed after EOF and isolates later runs by session', async () => {
  await mount()
  const spy = vi.spyOn(agentAPI, 'runExternalAgent')
  spy.mockResolvedValueOnce(
    response([
      { event: 'message', session_id: 'first', data: { content: 'Partial' } },
      { event: 'message_end', session_id: 'other', data: {} },
    ]),
  )
  await act(async () => runner.submit({ query: 'a', values: {} }))
  expect(runner.status).toBe(AgentRuntimeStatus.INTERRUPTED)
  expect(runner.rows.getMessages().at(-1)).toMatchObject({
    content: 'Partial',
    interrupted: true,
    isStreaming: false,
  })
  expect(runner.sessionId).toBe('first')
  spy.mockResolvedValueOnce(
    response([
      {
        event: 'message',
        session_id: 'other',
        data: { content: 'wrong session' },
      },
      { event: 'message', session_id: 'first', data: { content: 'Result' } },
      {
        event: 'workflow_finished',
        session_id: 'first',
        data: { outputs: {} },
      },
    ]),
  )
  await act(async () => runner.submit({ query: 'b', values: {} }))
  expect(spy.mock.calls[1]?.[0]?.session_id).toBe('first')
  expect(runner.status).toBe(AgentRuntimeStatus.SUCCESS)
  expect(runner.lastError).toBeUndefined()
  expect(runner.rows.getMessages()[1]).toMatchObject({
    content: 'Partial',
    interrupted: true,
  })
  expect(runner.rows.getMessages().at(-1)?.content).toBe('Result')
  expect(container.textContent).not.toContain('wrong session')
})

it('releases an open response, preserves partial text and lets the visitor submit again after Stop', async () => {
  await mount()
  const cancel = vi.fn()
  const spy = vi.spyOn(agentAPI, 'runExternalAgent')
  spy.mockResolvedValueOnce(
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"event":"message","data":{"content":"So far"}}\n\n',
            ),
          )
        },
        cancel,
      }),
      { headers: { 'Content-Type': 'text/event-stream' } },
    ),
  )
  let pending!: Promise<void>
  await act(async () => {
    pending = runner.submit({ query: 'draft', values: {} })
  })
  expect(runner.status).toBe(AgentRuntimeStatus.RUNNING)
  await act(async () => runner.stop())
  await pending
  expect(cancel).toHaveBeenCalledOnce()
  expect(spy.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
  expect(runner.status).toBe(AgentRuntimeStatus.STOPPED)
  expect(runner.rows.getMessages().at(-1)).toMatchObject({
    content: 'So far',
    locallyStopped: true,
    isStreaming: false,
  })
  spy.mockResolvedValueOnce(
    response([{ event: 'message', data: { content: 'Next' } }], true),
  )
  await act(async () => runner.submit({ query: 'next', values: {} }))
  expect(runner.status).toBe(AgentRuntimeStatus.SUCCESS)
  expect(runner.rows.getMessages().at(-1)?.content).toBe('Next')
})

it('preserves confirmed failure when frames follow it or the connection stays open', async () => {
  await mount()
  const cancel = vi.fn()
  vi.spyOn(agentAPI, 'runExternalAgent').mockResolvedValueOnce(
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              [
                { event: 'message', data: { content: 'Partial' } },
                { code: 500, message: 'private error' },
                { event: 'message', data: { content: 'ignored' } },
                { event: 'message_end', data: {} },
              ]
                .map((frame) => 'data: ' + JSON.stringify(frame) + '\n\n')
                .join(''),
            ),
          )
        },
        cancel,
      }),
      { headers: { 'Content-Type': 'text/event-stream' } },
    ),
  )
  await act(async () => runner.submit({ query: 'test', values: {} }))
  expect(cancel).toHaveBeenCalledOnce()
  expect(runner.status).toBe(AgentRuntimeStatus.ERROR)
  expect(runner.rows.getMessages().at(-1)).toMatchObject({
    content: 'Partial',
    error: enAgent.agent.runtime.runFailed,
    isStreaming: false,
  })
  expect(container.textContent).not.toContain('private error')
})

it('keeps the partial answer after an explicit session cancellation without reporting success or failure', async () => {
  await mount()
  const cancelled = 'Task has been canceled'
  vi.spyOn(agentAPI, 'runExternalAgent').mockResolvedValue(
    response([
      { event: 'message', session_id: 'current', data: { content: 'Partial' } },
      {
        event: 'error',
        code: 100,
        message: cancelled,
        session_id: 'current',
        data: { error: cancelled },
      },
    ]),
  )
  await act(async () => runner.submit({ query: 'go', values: {} }))
  expect(runner.status).toBe(AgentRuntimeStatus.STOPPED)
  expect(runner.lastError).toBeUndefined()
  expect(runner.rows.getMessages().at(-1)).toMatchObject({
    content: 'Partial',
    isStreaming: false,
    serverCancelled: true,
  })
  expect(JSON.stringify(runner.rows.getMessages())).not.toContain(cancelled)
})
