import { expect, it } from 'vitest'
import { createRuntimeEventReducer } from '../runtime-events'
import type { RuntimeMessage } from '../types'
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
