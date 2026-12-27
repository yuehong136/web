import { expect, it } from 'vitest'
import { createRuntimeEventReducer } from '../runtime-events'
import { consumeRuntimeRun } from '../runtime-stream'
import { buildRuntimeThoughtChainNodes } from '../thought-chain-utils'
import { AgentRuntimeStatus, type RuntimeMessage } from '../types'
import { normalizeRuntimeEvent } from '../utils'

const answer: RuntimeMessage = {
  id: 'local',
  role: 'assistant',
  content: '',
  isStreaming: true,
}

function run(frames: unknown[], failureText?: string) {
  const events = createRuntimeEventReducer()
  let message = answer
  const steps = frames.map((frame) => {
    const step = events.reduce(
      'local',
      normalizeRuntimeEvent(frame),
      failureText,
    )
    message = step.change ? step.change(message) : message
    return step
  })
  return { message, steps, events }
}

it('gathers streamed text and marks only that as deferrable', () => {
  const { message, steps } = run([
    {
      event: 'message',
      message_id: 'm1',
      task_id: 't1',
      data: { content: 'Hel' },
    },
    { event: 'message', message_id: 'm1', data: { content: 'lo' } },
    {
      event: 'message_end',
      message_id: 'm1',
      data: { reference: { chunks: [] } },
    },
  ])
  expect(steps.map((step) => step.streamed)).toEqual([true, true, false])
  expect(message).toMatchObject({
    content: 'Hello',
    isStreaming: false,
    answerCompleted: true,
    messageId: 'm1',
    taskId: 't1',
  })
})

it('keeps repeated Agent deltas including a final fragment and takes citations from message_end', () => {
  const reference = { chunks: [{ id: 'only', content: 'Source text' }] }
  const { message } = run([
    { event: 'message', data: { content: 'OK' } },
    { event: 'message', data: { content: 'OK' } },
    { event: 'message', data: { content: 'OKOK [ID:0]', final: true } },
    { event: 'message_end', data: { reference } },
  ])
  expect(message.content).toBe('OKOKOKOK [ID:0]')
  expect(message.reference).toEqual(reference)
  expect(message.answerCompleted).toBe(true)
})

it('keeps the text of two answers apart and forgets it on reset', () => {
  const events = createRuntimeEventReducer()
  const frame = (content: string) =>
    normalizeRuntimeEvent({
      event: 'message',
      message_id: 'm',
      data: { content },
    })
  const first = events.reduce('a', frame('one')).change!(answer)
  const second = events.reduce('b', frame('two')).change!(answer)
  expect([first.content, second.content]).toEqual(['one', 'two'])
  events.reset()
  expect(events.reduce('a', frame('new')).change!(answer).content).toBe('new')
})

it("shows a draft run's author the backend's own error text", () => {
  const { message, steps } = run([{ code: 500, message: 'driver exploded' }])
  expect(steps[0]).toMatchObject({
    failure: 'driver exploded',
    streamed: false,
  })
  expect(message).toMatchObject({
    content: 'driver exploded',
    error: 'driver exploded',
    isStreaming: false,
  })
  expect(message.logEvents).toBeUndefined()
})

it('shows a reader the fixed failure text and a failed step, never the backend text', () => {
  const coded = run([{ code: 500, message: 'driver exploded' }], 'Run failed')
  expect(coded.steps[0].failure).toBe('Run failed')
  expect(JSON.stringify(coded.message)).not.toContain('driver exploded')
  expect(coded.message.logEvents).toEqual([
    { event: 'error', data: { error: 'Run failed' } },
  ])

  const reported = run(
    [
      {
        event: 'workflow_finished',
        data: { outputs: { _ERROR: 'stack trace' } },
      },
    ],
    'Run failed',
  )
  expect(reported.steps[0].failure).toBe('Run failed')
  expect(reported.message).toMatchObject({
    content: 'Run failed',
    error: 'Run failed',
    isStreaming: false,
  })
})

it('fails a run on an error event without a code only where a fixed text exists', () => {
  const frame = { event: 'error', data: {} }
  expect(run([frame]).steps[0].failure).toBeUndefined()
  expect(run([frame], 'Run failed').steps[0].failure).toBe('Run failed')
})

it('does not treat an empty reported error as a failure', () => {
  const { message, steps } = run(
    [
      {
        event: 'workflow_finished',
        data: { outputs: { _ERROR: '', content: 'Done' } },
      },
    ],
    'Run failed',
  )
  expect(steps[0].failure).toBeUndefined()
  expect(message.error).toBeUndefined()
  expect(message.isStreaming).toBe(false)
})

it('keeps trace steps, cards and the wait for input on the answer', () => {
  const { message, steps } = run([
    {
      event: 'node_started',
      message_id: 'm1',
      data: { component_id: 'retrieval' },
    },
    { event: 'message', message_id: 'm1', data: { content: 'Answer' } },
    { event: 'message_end', message_id: 'm1', data: {} },
    {
      event: 'user_inputs',
      message_id: 'm1',
      data: { tips: 'Continue?', inputs: { ok: { type: 'boolean' } } },
    },
  ])
  expect(steps.map((step) => step.streamed)).toEqual([
    false,
    true,
    false,
    false,
  ])
  expect(message.logEvents?.map((event) => event.event)).toContain(
    'node_started',
  )
  expect(message).toMatchObject({
    tips: 'Continue?',
    separateInputPrompt: true,
    isStreaming: false,
  })
  expect(message.awaitingInputs).toHaveLength(1)
})

it('leaves the row alone for a frame that only names the session', () => {
  expect(run([{ session_id: 's1' }]).steps[0].change).toBeUndefined()
})

it('keeps reader steps useful without previewing tool payloads as replies', () => {
  const node = {
    event: 'node_finished',
    message_id: 'm1',
    data: {
      component_id: 'Tool:1',
      component_name: 'Lookup',
      component_type: 'Tool',
      elapsed_time: 0,
      inputs: { token: 'private input' },
      thoughts: 'private thought',
      outputs: { result: 'private intermediate result' },
      trace: [{ error: 'private trace' }],
    },
  }
  const reader = run([node], 'Run failed').message
  expect(reader.content).toBe('')
  expect(reader.logEvents).toEqual([
    {
      event: 'node_finished',
      data: {
        component_id: 'Tool:1',
        component_name: 'Lookup',
        component_type: 'Tool',
        elapsed_time: 0,
      },
    },
  ])
  expect(JSON.stringify(reader)).not.toContain('private')
  const final = run(
    [
      node,
      {
        event: 'workflow_finished',
        message_id: 'm1',
        data: {
          inputs: node.data.inputs,
          outputs: { content: 'Answer', trace: 'private' },
        },
      },
    ],
    'Run failed',
  ).message
  expect(final.content).toBe('Answer')
  expect(JSON.stringify(final)).not.toContain('private')
  expect(run([node]).message.logEvents?.[0].data).toEqual(node.data)
})

it.each(['error', 'workflow_finished', 'node_finished'])(
  'excludes the raw %s frame from the reader row, even with a message id',
  (event) => {
    const { message, steps } = run(
      [
        { event: 'message', message_id: 'm1', data: { content: 'Partial' } },
        {
          event,
          message_id: 'm1',
          ...(event === 'error' && { code: 502, message: 'private error' }),
          data: {
            component_id: 'Tool:1',
            error: 'private reason',
            outputs: {
              _ERROR: 'private stack',
              content: 'private debug',
              downloads: [{ name: 'private result' }],
            },
          },
        },
      ],
      'Run failed',
    )
    expect(JSON.stringify(message)).not.toContain('private')
    expect(message.content).toBe('Partial')
    expect(message.logEvents).toHaveLength(1)
    expect(message.logEvents?.[0].data.error).toBe('Run failed')
    // A workflow may recover from the failure of one tool.
    expect(steps.at(-1)?.failure).toBe(
      event === 'node_finished' ? undefined : 'Run failed',
    )
  },
)

const dependencyError = 'Workflow input dependency has not completed'

it.each(['draft', 'session'])(
  'ends a rejected %s batch without phantom steps and accepts a corrected run',
  async (surface) => {
    const draft = surface === 'draft'
    const reducer = createRuntimeEventReducer()
    const begin = [
      { event: 'node_started', data: { component_id: 'begin' } },
      { event: 'node_finished', data: { component_id: 'begin' } },
    ]
    async function read(frames: { event: string; [key: string]: unknown }[]) {
      let row = answer
      const body = frames
        .map(
          (frame) =>
            'data:' +
            JSON.stringify(
              frame.event === 'error' ? frame : { message_id: 'msg', ...frame },
            ) +
            '\n\n',
        )
        .join('')
      const status = await consumeRuntimeRun(
        new Response(body, {
          headers: { 'Content-Type': 'text/event-stream' },
        }),
        {
          isActive: () => true,
          onEvent(event) {
            const step = reducer.reduce(
              row.id,
              event,
              draft ? undefined : 'Run failed',
            )
            if (step.change) row = step.change(row)
            return Boolean(step.failure)
          },
        },
      )
      return {
        row,
        status,
        steps: buildRuntimeThoughtChainNodes(row.logEvents, row.isStreaming),
      }
    }
    const rejected = await read([
      ...begin,
      {
        event: 'error',
        code: draft ? 500 : 100,
        message: dependencyError,
        data: draft ? false : { error: dependencyError },
      },
      // Even a stale terminal frame cannot turn this failure into an answer.
      {
        event: 'workflow_finished',
        data: { outputs: { content: 'inactive-preview' } },
      },
    ])
    expect(rejected.status).toBe(AgentRuntimeStatus.ERROR)
    const error = draft ? dependencyError : 'Run failed'
    expect(rejected.row).toMatchObject({
      content: error,
      error,
      isStreaming: false,
    })
    expect(rejected.row.answerCompleted).not.toBe(true)
    expect(rejected.steps.map((step) => [step.eventName, step.status])).toEqual(
      draft
        ? [['node_started', 'success']]
        : [
            ['node_started', 'success'],
            ['error', 'error'],
          ],
    )
    if (!draft) expect(JSON.stringify(rejected)).not.toContain(dependencyError)

    reducer.reset()
    const retry = await read([
      ...begin,
      ...['x', 'join'].flatMap((content) => {
        const data = { component_id: 'Message:' + content }
        return [
          { event: 'node_started', data },
          { event: 'message', data: { content } },
          { event: 'node_finished', data },
          { event: 'message_end', data: {} },
        ]
      }),
      { event: 'workflow_finished', data: { outputs: { content: 'join' } } },
    ])
    expect(retry.status).toBe(AgentRuntimeStatus.SUCCESS)
    expect(retry.row).toMatchObject({
      content: 'xjoin',
      isStreaming: false,
      answerCompleted: true,
    })
    expect(retry.row.error).toBeUndefined()
    expect(
      retry.steps
        .filter((step) => step.eventName === 'node_started')
        .map((step) => step.componentId),
    ).toEqual(['begin', 'Message:x', 'Message:join'])
    expect(retry.steps.every((step) => step.status === 'success')).toBe(true)
  },
)

it.each(['draft', 'session'])(
  'keeps completed predecessors when a nested %s assignment is rejected and displays a literal on retry',
  (surface) => {
    const draft = surface === 'draft'
    const node = (component_id: string) =>
      ['node_started', 'node_finished'].map((event) => ({
        event,
        message_id: 'answer',
        data: { component_id },
      }))
    const prefix = [...node('begin'), ...node('VariableAssigner:a')]
    const failure = draft ? undefined : 'Run failed'
    const { message } = run(
      [
        ...prefix,
        {
          event: 'error',
          code: draft ? 500 : 100,
          message: dependencyError,
          data: draft ? false : { error: dependencyError },
        },
      ],
      failure,
    )
    expect(message.error).toBe(failure ?? dependencyError)
    expect(message.isStreaming).toBe(false)
    expect(message.answerCompleted).not.toBe(true)
    const timeline = buildRuntimeThoughtChainNodes(message.logEvents)
    expect(
      timeline
        .filter((step) => step.status === 'success')
        .map((step) => step.componentId),
    ).toEqual(['begin', 'VariableAssigner:a'])
    expect(
      timeline.some(
        (step) =>
          step.status === 'loading' ||
          step.componentId === 'VariableAssigner:b',
      ),
    ).toBe(false)

    const literal = 'copy:{Message:draft@content}'
    const [start, finish] = node('Message:answer')
    const retry = run(
      [
        ...prefix,
        ...node('VariableAssigner:b'),
        start,
        { event: 'message', data: { content: 'dest=' } },
        { event: 'message', data: { content: literal } },
        finish,
        { event: 'message_end', data: {} },
        {
          event: 'workflow_finished',
          data: { outputs: { content: 'dest=' + literal } },
        },
      ],
      failure,
    )
    expect(retry.message).toMatchObject({
      content: 'dest=' + literal,
      isStreaming: false,
      answerCompleted: true,
    })
    expect(retry.message.error).toBeUndefined()
    expect(
      buildRuntimeThoughtChainNodes(retry.message.logEvents).map(
        (step) => step.componentId,
      ),
    ).toEqual([
      'begin',
      'VariableAssigner:a',
      'VariableAssigner:b',
      'Message:answer',
    ])
  },
)

it('keeps the files from every message_end when final outputs repeat one document', () => {
  const file = {
    doc_id: 'first',
    filename: 'report.txt',
    mime_type: 'text/plain',
    size: 7,
  }
  const { message } = run([
    { event: 'message', data: { content: 'reports' } },
    { event: 'message_end', data: { downloads: [file] } },
    {
      event: 'message_end',
      data: { downloads: [{ ...file, doc_id: 'second' }] },
    },
    { event: 'workflow_finished', data: { outputs: { downloads: [file] } } },
  ])
  expect(message.files?.map((f) => [f.doc_id, f.name])).toEqual([
    ['first', 'report.txt'],
    ['second', 'report.txt'],
  ])
  expect(message.content).toBe('reports')
  expect(message.isStreaming).toBe(false)
})
