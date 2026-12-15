import { expect, it, vi } from 'vitest'
import { createRuntimeEventReducer } from '../runtime-events'
import {
  activeRuntimeToolCall,
  buildRuntimeToolCalls,
} from '../runtime-tool-calls'
import { buildRuntimeThoughtChainNodes } from '../thought-chain-utils'
import type { RuntimeMessage } from '../types'
import { normalizeRuntimeEvent } from '../utils'

const FILE = {
  id: 'f'.repeat(32),
  name: 'image-1.png',
  url: `/api/v1/documents/runtime/${'f'.repeat(32)}/image`,
  mime_type: 'image/png',
  size: 40,
}

const started = {
  event: 'node_started',
  message_id: 'm1',
  task_id: 't1',
  data: {
    component_id: 'Agent:one',
    component_name: 'Agent',
    component_type: 'Agent',
    thoughts: 'starting from the prompt',
  },
}
const called = {
  event: 'tool_call',
  message_id: 'm1',
  data: {
    call_id: 'c1',
    component_id: 'Agent:one',
    tool: 'image_generation_0',
    tool_type: 'ImageGeneration',
    status: 'running',
    args: { prompt: 'a red kite' },
    expected_output: { type: 'image', count: 2, size: '1536x1024' },
  },
}
const result = (data: Record<string, unknown>) => ({
  event: 'tool_result',
  message_id: 'm1',
  data: {
    call_id: 'c1',
    component_id: 'Agent:one',
    tool: 'image_generation_0',
    tool_type: 'ImageGeneration',
    duration_ms: 32100,
    ...data,
  },
})
const finished = {
  event: 'node_finished',
  message_id: 'm1',
  data: {
    component_id: 'Agent:one',
    component_name: 'Agent',
    component_type: 'Agent',
    elapsed_time: 33,
    outputs: { content: 'done' },
  },
}

function reduce(frames: unknown[], failureText?: string) {
  const events = createRuntimeEventReducer()
  let message: RuntimeMessage = {
    id: 'local',
    role: 'assistant',
    content: '',
    isStreaming: true,
  }
  for (const frame of frames) {
    const step = events.reduce(
      'local',
      normalizeRuntimeEvent(frame),
      failureText,
    )
    message = step.change ? step.change(message) : message
  }
  return message
}

it('shows a call as running from its start and settles it under the same id', () => {
  vi.spyOn(Date, 'now').mockReturnValue(5_000)
  const running = reduce([started, called])
  vi.restoreAllMocks()

  const [step] = buildRuntimeThoughtChainNodes(running.logEvents, true)
  expect(step.status).toBe('loading')
  expect(step.tools).toEqual([
    {
      callId: 'c1',
      componentId: 'Agent:one',
      tool: 'image_generation_0',
      toolType: 'ImageGeneration',
      status: 'running',
      // Counted by this client from when it saw the call start.
      startedAt: 5_000,
      args: { prompt: 'a red kite' },
      argsTruncated: false,
      expectedOutput: { type: 'image', count: 2, width: 1536, height: 1024 },
      files: [],
    },
  ])
  expect(activeRuntimeToolCall(step.tools)?.callId).toBe('c1')

  const done = reduce([
    started,
    called,
    result({ status: 'completed', files: [FILE] }),
    finished,
  ])
  const [settled] = buildRuntimeThoughtChainNodes(done.logEvents, false)
  expect(settled.status).toBe('success')
  // The call's events are not the step's own: its count and its output stay its own.
  expect(settled.eventCount).toBe(2)
  expect(settled.outputs).toEqual({ content: 'done' })
  expect(settled.tools).toHaveLength(1)
  expect(settled.tools[0]).toMatchObject({
    status: 'completed',
    durationMs: 32100,
    files: [
      {
        id: FILE.id,
        name: FILE.name,
        url: FILE.url,
        mimeType: 'image/png',
      },
    ],
  })
  expect(activeRuntimeToolCall(settled.tools)).toBeUndefined()
})

it('keeps a failed call from failing the step that can still answer', () => {
  const message = reduce([
    started,
    called,
    result({
      status: 'failed',
      error: 'Your request was rejected by the safety system.',
      error_code: 'moderation_blocked',
    }),
    finished,
  ])
  const [step] = buildRuntimeThoughtChainNodes(message.logEvents, false)
  expect(step.status).toBe('success')
  expect(step.error).toBeUndefined()
  expect(step.tools[0]).toMatchObject({
    status: 'failed',
    errorCode: 'moderation_blocked',
    error: 'Your request was rejected by the safety system.',
  })
})

it('says under the step that its model was not given the tools', () => {
  const warned = {
    event: 'node_warning',
    message_id: 'm1',
    data: {
      component_id: 'Agent:one',
      type: 'unsupported',
      feature: 'tools',
      model: 'gpt-6.2-astra',
    },
  }
  const unknown = {
    ...warned,
    data: { ...warned.data, feature: 'something this client has no words for' },
  }
  const message = reduce([started, warned, warned, unknown, finished])

  const steps = buildRuntimeThoughtChainNodes(message.logEvents, false)

  // The warning is about the step: it is not a step, an event of the step
  // or a failure of it, and the run that repeats it says it once.
  expect(steps).toHaveLength(1)
  expect(steps[0]).toMatchObject({ status: 'success', eventCount: 2 })
  expect(steps[0].warnings).toEqual([
    { type: 'unsupported', feature: 'tools', model: 'gpt-6.2-astra' },
  ])
  // A published Agent's reader is not told how the Agent is set up.
  const reader = reduce([started, warned, finished], 'Run failed')
  expect(
    buildRuntimeThoughtChainNodes(reader.logEvents, false)[0].warnings,
  ).toEqual([])
})

it('does not call a result confirmed when the run ended without one', () => {
  const message = reduce([started, called])
  const [step] = buildRuntimeThoughtChainNodes(message.logEvents, false)
  expect(step.status).toBe('abort')
  expect(step.tools[0].status).toBe('abort')
  // A call is a row of its step, never a step of its own.
  expect(buildRuntimeThoughtChainNodes([called], true)).toEqual([])
})

it('gives a reader the tool and its outcome without arguments or provider text', () => {
  vi.spyOn(Date, 'now').mockReturnValue(7_000)
  const waiting = reduce([started, called], 'The run failed.')
  vi.restoreAllMocks()
  // A reader's wait is counted like the builder's.
  expect(buildRuntimeToolCalls(waiting.logEvents, true)[0]).toMatchObject({
    status: 'running',
    startedAt: 7_000,
  })

  const message = reduce(
    [
      started,
      called,
      result({
        status: 'failed',
        error: 'provider wording',
        error_code: 'moderation_blocked',
      }),
    ],
    'The run failed.',
  )
  const kept = message.logEvents ?? []
  expect(kept.map(({ event }) => event)).toEqual([
    'node_started',
    'tool_call',
    'tool_result',
  ])
  expect(JSON.stringify(kept)).not.toMatch(
    /a red kite|provider wording|starting from the prompt/,
  )
  const [call] = buildRuntimeToolCalls(kept, false)
  expect(call).toMatchObject({
    tool: 'image_generation_0',
    toolType: 'ImageGeneration',
    status: 'failed',
    errorCode: 'moderation_blocked',
    expectedOutput: { type: 'image', count: 2, width: 1536, height: 1024 },
  })
  expect(call.args).toBeUndefined()
  expect(call.error).toBeUndefined()
  // A failed call is not the run's failure: the answer row carries no error.
  expect(message.error).toBeUndefined()
})

it('holds a sane place whatever a frame claims to expect', () => {
  const expected = (expected_output: unknown) =>
    buildRuntimeToolCalls(
      [{ event: 'tool_call', data: { call_id: 'c', expected_output } }],
      true,
    )[0].expectedOutput
  expect(expected({ type: 'image', count: 500, size: 'auto' })).toEqual({
    type: 'image',
    count: 8,
  })
  expect(expected({ type: 'image', count: 0, size: '0x10' })).toEqual({
    type: 'image',
    count: 1,
  })
  expect(expected({ type: 'video', count: 1 })).toBeUndefined()
  expect(
    buildRuntimeToolCalls([{ event: 'tool_call', data: {} }], true),
  ).toEqual([])
})
