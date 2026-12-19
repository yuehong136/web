import assert from 'node:assert/strict'
import test from 'node:test'
import { AgentRuntimeStatus } from '../../runtime-workbench/types'
import {
  buildLiveLogDetailViewModel,
  buildSessionLogDetailViewModel,
} from '../hooks/use-log-detail'

test('live running detail does not expose trace items', () => {
  const viewModel = buildLiveLogDetailViewModel({
    controllerStatus: AgentRuntimeStatus.RUNNING,
    controllerSessionId: 'session-1',
    beginInputs: [],
    messages: [
      {
        id: 'assistant-local',
        role: 'assistant',
        content: 'streaming',
        messageId: 'message-1',
      },
    ],
    currentMessageId: 'message-1',
    traceItems: [
      {
        component_id: 'begin',
        component_name: 'Begin',
        status: 'success',
      },
    ],
  })

  assert.equal(viewModel.status, 'running')
  assert.equal(viewModel.traceItems.length, 0)
  assert.equal(viewModel.traceUnavailableReason, undefined)
})

test('live success detail includes terminal trace items', () => {
  const viewModel = buildLiveLogDetailViewModel({
    controllerStatus: AgentRuntimeStatus.SUCCESS,
    controllerSessionId: 'session-1',
    beginInputs: [],
    messages: [
      {
        id: 'assistant-local',
        role: 'assistant',
        content: 'done',
        messageId: 'message-1',
      },
    ],
    currentMessageId: 'message-1',
    traceItems: [
      {
        component_id: 'answer',
        component_name: 'Answer',
        status: 'success',
      },
    ],
  })

  assert.equal(viewModel.status, 'success')
  assert.equal(viewModel.traceItems.length, 1)
  assert.deepEqual(viewModel.latestOutput, { kind: 'text', value: 'done' })
})

test('session without latest real message id does not request trace', () => {
  const viewModel = buildSessionLogDetailViewModel({
    session: {
      id: 'session-1',
      messages: [{ id: 'assistant-123', role: 'assistant', content: 'done' }],
    },
    latestMessageId: undefined,
    traceItems: [],
  })

  assert.equal(viewModel.traceUnavailableReason, 'no-message-id')
  assert.equal(viewModel.traceItems.length, 0)
})

test('session terminal empty trace is marked redis evicted', () => {
  const viewModel = buildSessionLogDetailViewModel({
    session: {
      id: 'session-1',
      messages: [{ id: 'message-real-1', role: 'assistant', content: 'done' }],
    },
    latestMessageId: 'message-real-1',
    traceItems: [],
  })

  assert.equal(viewModel.traceUnavailableReason, 'redis-evicted')
})

test('session errors produce error status and banner message', () => {
  const viewModel = buildSessionLogDetailViewModel({
    session: {
      id: 'session-1',
      errors: 'backend failed',
      messages: [{ id: 'message-real-1', role: 'assistant', content: 'done' }],
    },
    latestMessageId: 'message-real-1',
    traceItems: [],
  })

  assert.equal(viewModel.status, 'error')
  assert.equal(viewModel.errorMessage, 'backend failed')
})

test('live split pause keeps latest answer output, unique transcript IDs and its static prompt', () => {
  const viewModel = buildLiveLogDetailViewModel({
    controllerStatus: AgentRuntimeStatus.SUCCESS,
    beginInputs: [],
    messages: [
      {
        id: 'local-answer',
        messageId: 'original-wait',
        role: 'assistant',
        content: 'Completed answer',
      },
      {
        id: 'prompt-display',
        sourceMessageId: 'local-answer',
        messageId: 'original-wait',
        role: 'assistant',
        content: '',
        tips: 'Continue?',
      },
    ],
    traceItems: [],
  })
  assert.deepEqual(viewModel.latestOutput, {
    kind: 'text',
    value: 'Completed answer',
  })
  assert.deepEqual(
    viewModel.transcript.map((message) => message.id),
    ['original-wait', 'prompt-display'],
  )
  assert.deepEqual(viewModel.transcript[1]?.runtime_pause, {
    tips: 'Continue?',
    answer_completed: false,
  })
})

for (const status of [
  AgentRuntimeStatus.INTERRUPTED,
  AgentRuntimeStatus.STOPPED,
]) {
  test(`a ${status} run can inspect its recorded steps without claiming a result`, () => {
    const viewModel = buildLiveLogDetailViewModel({
      controllerStatus: status,
      currentMessageId: 'message-1',
      messages: [{ id: 'row-1', role: 'assistant', content: 'Partial text' }],
      beginInputs: [],
      traceItems: [
        { component_id: 'lookup', component_name: 'Lookup', status: 'success' },
      ],
    })
    assert.equal(viewModel.status, status)
    assert.equal(viewModel.traceItems.length, 1)
    assert.equal(viewModel.latestOutput?.value, 'Partial text')
  })
}

test('live log shows only terminal per-run usage and omits incomplete splits', () => {
  const complete = {
    calls: 3,
    total_tokens: 128,
    prompt_tokens: 108,
    completion_tokens: 20,
  }
  const run = (usage: unknown, controllerStatus = AgentRuntimeStatus.SUCCESS) =>
    buildLiveLogDetailViewModel({
      controllerStatus,
      beginInputs: [],
      messages: [],
      traceItems: [],
      runtimeEvents: [
        { event: 'node_finished', data: { usage: complete } },
        { event: 'workflow_finished', data: { usage } },
      ],
    }).usage
  assert.deepEqual(run(complete), {
    calls: 3,
    total: 128,
    split: { input: 108, output: 20 },
  })
  assert.deepEqual(run({ ...complete, total_tokens: 500 }), {
    calls: 3,
    total: 500,
    split: undefined,
  })
  assert.deepEqual(
    run({ calls: 0, total_tokens: 0, prompt_tokens: 0, completion_tokens: 0 }),
    { calls: 0, total: 0, split: { input: 0, output: 0 } },
  )
  assert.equal(run(undefined), undefined)
  assert.equal(run({ ...complete, calls: -1 }), undefined)
  assert.equal(run({ ...complete, total_tokens: '128' }), undefined)
  assert.equal(run(complete, AgentRuntimeStatus.RUNNING), undefined)
})
