import { expect, it } from 'vitest'
import { createRuntimeEventReducer } from '../runtime-events'
import { consumeRuntimeRun } from '../runtime-stream'
import { buildRuntimeThoughtChainNodes } from '../thought-chain-utils'
import { AgentRuntimeStatus, type RuntimeMessage } from '../types'

const agent = 'Agent:source'
const first = 'Message:first'
const last = 'Message:last'
const delta = (content: string) => ({ event: 'message', data: { content } })
const start = (component_id: string) => ({
  event: 'node_started',
  data: { component_id },
})
const finish = (component_id: string, error?: string, content?: string) => ({
  event: 'node_finished',
  data: { component_id, error, outputs: { content } },
})
const tool = {
  component_id: agent,
  call_id: 'one',
  tool: 'count_0',
  tool_type: 'Fixture',
}
const call = [
  { event: 'tool_call', data: { ...tool, status: 'running' } },
  { event: 'tool_result', data: { ...tool, status: 'success' } },
]
const success = [
  {
    event: 'workflow_finished',
    data: { outputs: { content: 'B[alpha-beta]' } },
  },
  { event: 'message_end', data: {} },
  { event: 'message_end', data: {} },
]

async function consume(
  frames: { event: string; [key: string]: unknown }[],
  reader: boolean,
) {
  const body = frames
    .map(
      (frame) =>
        'data:' +
        JSON.stringify(
          frame.event === 'error' ? frame : { message_id: 'message', ...frame },
        ) +
        '\n\n',
    )
    .join('')
  let row: RuntimeMessage = {
    id: 'local',
    role: 'assistant',
    content: '',
    isStreaming: true,
  }
  const reducer = createRuntimeEventReducer()
  const status = await consumeRuntimeRun(
    new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }),
    {
      isActive: () => true,
      onEvent(event) {
        const step = reducer.reduce(
          row.id,
          event,
          reader ? 'Run failed' : undefined,
        )
        if (step.change) row = step.change(row)
        return Boolean(step.failure)
      },
    },
  )
  return {
    status,
    row,
    steps: buildRuntimeThoughtChainNodes(row.logEvents, row.isStreaming),
  }
}

it.each([false, true])(
  'renders both messages once for one tool execution (reader %s)',
  async (reader) => {
    const { status, row, steps } = await consume(
      [
        start(agent),
        ...call,
        finish(agent),
        start(first),
        start(last),
        delta('A['),
        delta('alpha-beta'),
        delta(']'),
        finish(first),
        delta('B['),
        delta('alpha-beta'),
        delta(']'),
        finish(last),
        ...success,
      ],
      reader,
    )
    expect(status).toBe(AgentRuntimeStatus.SUCCESS)
    expect(row).toMatchObject({
      content: 'A[alpha-beta]B[alpha-beta]',
      answerCompleted: true,
      isStreaming: false,
    })
    expect(steps.map((s) => s.componentId)).toEqual([agent, first, last])
    expect(steps.every((s) => s.status === 'success')).toBe(true)
    expect(steps.flatMap((s) => s.tools)).toHaveLength(1)
  },
)

it.each([false, true])(
  'keeps partial text and terminates both steps on deferred failure (reader %s)',
  async (reader) => {
    const message = 'Model stream failed.'
    const failure = {
      event: 'error',
      code: reader ? 100 : 500,
      message,
      data: reader ? { error: message } : false,
    }
    const { status, row, steps } = await consume(
      [
        start(agent),
        start(first),
        delta('A['),
        ...call,
        delta('alpha'),
        finish(agent, message),
        finish(first, message),
        failure,
        ...success,
      ],
      reader,
    )
    expect(status).toBe(AgentRuntimeStatus.ERROR)
    expect(row).toMatchObject({
      content: 'A[alpha',
      error: reader ? 'Run failed' : message,
      isStreaming: false,
    })
    expect(row.answerCompleted).not.toBe(true)
    expect(
      steps
        .filter((step) => [agent, first].includes(step.componentId))
        .map((s) => s.status),
    ).toEqual(['error', 'error'])
    expect(steps.flatMap((s) => s.tools)).toHaveLength(1)
    if (reader) expect(JSON.stringify(row)).not.toContain(message)
  },
)

it.each([true, false])(
  'settles both producers when the first one fails (%s)',
  async (firstFailed) => {
    const second = 'Agent:second'
    const message = 'Model stream failed.'
    const { status, row, steps } = await consume(
      [
        start(agent),
        start(second),
        start(first),
        delta('Aalpha'),
        ...(firstFailed ? [] : [delta('-beta, Balpha')]),
        finish(agent, firstFailed ? message : undefined),
        finish(second, firstFailed ? 'Stream was not consumed.' : message),
        finish(first, message),
        { event: 'error', code: 500, message, data: false },
      ],
      false,
    )
    expect(status).toBe(AgentRuntimeStatus.ERROR)
    expect(row.isStreaming).toBe(false)
    expect(row.answerCompleted).not.toBe(true)
    expect(row.content).toBe(firstFailed ? 'Aalpha' : 'Aalpha-beta, Balpha')
    expect(steps.map((step) => [step.componentId, step.status])).toEqual([
      [agent, firstFailed ? 'error' : 'success'],
      [second, 'error'],
      [first, 'error'],
    ])
  },
)

it.each([false, true])(
  'marks the producer as failed before either template starts (reader %s)',
  async (reader) => {
    const message = 'Model execution failed.'
    const { status, row, steps } = await consume(
      [
        start(agent),
        ...call,
        finish(agent, message),
        { event: 'error', code: reader ? 100 : 500, message, data: false },
      ],
      reader,
    )
    expect(status).toBe(AgentRuntimeStatus.ERROR)
    const error = reader ? 'Run failed' : message
    expect(row).toMatchObject({ content: error, error, isStreaming: false })
    expect(row.answerCompleted).not.toBe(true)
    expect(steps.find((step) => step.componentId === agent)?.status).toBe(
      'error',
    )
    expect(steps.some((step) => step.status === 'abort')).toBe(false)
    expect(steps.flatMap((s) => s.tools)).toHaveLength(1)
    if (reader) expect(JSON.stringify(row)).not.toContain(message)
  },
)

const second = 'Agent:second'
const modelError = 'Model execution failed.'
const streamError = 'Model stream failed.'
const unopened = 'Stream was not consumed.'

for (const reversed of [true, false]) {
  const models = reversed ? [second, agent] : [agent, second]
  it.each([agent, second, 'both'])(
    'preserves parallel model results for failure of %s with ' +
      models[0] +
      ' first',
    async (failed) => {
      const failedStep = (id: string) => id === failed || failed === 'both'
      const { status, row, steps } = await consume(
        [
          ...models.map(start),
          ...call,
          ...models.map((id) =>
            failedStep(id)
              ? finish(id, modelError)
              : finish(id, undefined, 'sibling preview'),
          ),
          { event: 'error', message: modelError, code: 500, data: false },
        ],
        false,
      )
      expect(status).toBe(AgentRuntimeStatus.ERROR)
      expect(row.isStreaming).toBe(false)
      expect(row.answerCompleted).not.toBe(true)
      expect(row.content).toBe(modelError)
      expect(steps.map((s) => [s.componentId, s.status])).toEqual(
        models.map((id) => [id, failedStep(id) ? 'error' : 'success']),
      )
      expect(steps.flatMap((s) => s.tools)).toHaveLength(1)
    },
  )
  it.each([true, false])(
    'settles the other template before retry with ' +
      models[0] +
      ' first (reader %s)',
    async (reader) => {
      const templates = reversed ? [first, last] : [last, first]
      const opening = [
        ...models.map(start),
        finish(agent),
        ...templates.map(start),
      ]
      const earlier = [delta('Calpha-beta'), finish(last)]
      const failed = await consume(
        [
          ...opening,
          ...(reversed ? [] : earlier),
          delta('Aalpha-beta, Balpha'),
          finish(second, streamError),
          finish(first, streamError),
          ...(reversed ? [finish(last, unopened)] : []),
          { event: 'error', message: streamError, code: 500, data: false },
        ],
        reader,
      )
      expect(failed.status).toBe(AgentRuntimeStatus.ERROR)
      expect(failed.row.isStreaming).toBe(false)
      expect(failed.row.answerCompleted).not.toBe(true)
      expect(failed.row.content).toBe(
        (reversed ? '' : 'Calpha-beta') + 'Aalpha-beta, Balpha',
      )
      expect(failed.steps.find((s) => s.componentId === last)?.status).toBe(
        reversed ? 'error' : 'success',
      )
      expect(
        failed.steps
          .filter((s) => [first, second].includes(s.componentId))
          .map((s) => s.status),
      ).toEqual(['error', 'error'])
      expect(failed.steps.some((s) => s.status === 'abort')).toBe(false)
      if (reader) expect(JSON.stringify(failed.row)).not.toContain(unopened)
      const retry = await consume(
        [
          ...opening,
          ...(reversed ? [] : earlier),
          delta('Aalpha-beta, Balpha-two'),
          finish(second),
          finish(first),
          ...(reversed ? earlier : []),
          ...success,
        ],
        reader,
      )
      expect(retry.status).toBe(AgentRuntimeStatus.SUCCESS)
      expect(retry.row.error).toBeFalsy()
      expect(retry.row.isStreaming).toBe(false)
      expect(retry.row.answerCompleted).toBe(true)
      expect(retry.steps.map((s) => s.status)).toEqual(Array(4).fill('success'))
    },
  )
}
