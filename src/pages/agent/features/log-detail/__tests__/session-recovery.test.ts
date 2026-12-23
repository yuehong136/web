import assert from 'node:assert/strict'
import test from 'node:test'
import type { AgentSession } from '@/types/agent'
import {
  adaptAgentSession,
  buildSessionErrorSummary,
  extractSessionRuntimeEvents,
  extractSessionStatus,
} from '../../../adapters/session'
import { mapSessionMessagesToRuntimeMessages } from '../../../explore/utils'
import { AgentRuntimeStatus } from '../../runtime-workbench/types'
import {
  buildLiveLogDetailViewModel,
  buildSessionLogDetailViewModel,
} from '../hooks/use-log-detail'

const source = 'LLM:source'
const recover = 'Message:recover'
const diagnostic = 'Model execution failed.'
const traceItems = [
  {
    component_id: source,
    component_name: 'LLM',
    status: 'failed',
    message: diagnostic,
  },
]
const user = { id: 'turn', role: 'user', content: 'run' }
const answer = { id: 'turn', role: 'assistant', content: 'recovered' }
const handler = {
  exception_method: 'goto',
  exception_goto: [recover],
  outputs: { _ERROR: { value: diagnostic } },
}
function snapshot(
  params: Record<string, unknown> = handler,
  path: string[] = [source, recover],
) {
  return {
    path,
    components: {
      [source]: { obj: { component_name: 'LLM', params } },
      [recover]: {
        obj: {
          component_name: 'Message',
          params: { outputs: { content: { value: answer.content } } },
        },
      },
    },
  }
}
function turn(patch: Partial<AgentSession> = {}) {
  return adaptAgentSession({
    id: 'session',
    messages: [user, answer],
    errors: '',
    dsl: snapshot(),
    ...patch,
  })
}

test('a persisted exception route keeps its failed step without creating a second failed answer', () => {
  for (const dsl of [
    snapshot(),
    JSON.stringify(snapshot()),
    snapshot(
      {
        ...handler,
        exception_method: 'comment',
        exception_default_value: answer.content,
      },
      [source],
    ),
  ]) {
    const session = turn({ dsl })
    assert.equal(extractSessionStatus(session), 'success')
    assert.equal(
      extractSessionRuntimeEvents(session)[0]?.data?.error,
      diagnostic,
    )
    const rows = mapSessionMessagesToRuntimeMessages(session, 'Run failed')
    assert.deepEqual(
      rows.map((m) => m.content),
      ['run', 'recovered'],
    )
    assert.equal(buildSessionErrorSummary(session, traceItems), undefined)
    const log = buildSessionLogDetailViewModel({
      session,
      traceItems,
      latestMessageId: 'turn',
    })
    assert.equal(log.status, 'success')
    assert.equal(log.errorMessage, undefined)
    assert.equal(log.traceRun.status, 'success')
    assert.equal(log.traceRun.summary.errorCount, 1)
    assert.equal(
      log.traceRun.spans.find((s) => s.componentId === source)?.status,
      'error',
    )
  }
})

test('a malformed explicit status cannot confirm a recovered turn', () => {
  for (const field of ['status', 'runtime_status', 'state']) {
    assert.equal(
      extractSessionStatus(turn({ [field]: ' Completed ' })),
      'success',
    )
    for (const value of [['success'], { toString: 'ok' }, false, 0]) {
      const session = turn({ [field]: value })
      assert.equal(extractSessionStatus(session), 'error')
      assert.ok(buildSessionErrorSummary(session, traceItems))
    }
  }
})

test('only a string target identifies a visited exception handler', () => {
  const dsl = snapshot({ ...handler, exception_goto: [[recover], null, 0] })
  assert.equal(extractSessionStatus(turn({ dsl })), 'error')
  assert.equal(extractSessionStatus(turn()), 'success')
})

test('a configured handler alone, stale output, a different turn or an unresolved sibling cannot confirm recovery', () => {
  const unrelated = 'VariableAssigner:failed'
  const invalid = snapshot(handler, [source, recover, unrelated])
  const other = {
    obj: {
      component_name: 'VariableAssigner',
      params: { outputs: { _ERROR: { value: 'not handled' } } },
    },
  }
  const patches: Partial<AgentSession>[] = [
    { errors: 'failed after recovery' },
    { status: 'failed' },
    { runtime_status: 'interrupted' },
    { state: 'running' },
    { errors: undefined },
    { messages: [answer, user] },
    {
      messages: [
        { ...user, id: ' ' },
        { ...answer, id: ' ' },
      ],
    },
    { messages: [user, { ...answer, id: 'prior' }] },
    { messages: [{ role: 'user' }, { role: 'assistant' }] },
    {
      messages: [
        { ...user, id: 'message-123' },
        { ...answer, id: 'message-123' },
      ],
    },
    { messages: [user, { ...answer, error: 'failed' }] },
    {
      messages: [user, { ...answer, runtime_pause: { inputs: { name: {} } } }],
    },
    { dsl: snapshot(handler, [recover, source]) },
    { dsl: snapshot(handler, [source]) },
    { dsl: snapshot({ ...handler, exception_method: '', exception_goto: [] }) },
    {
      dsl: snapshot({
        ...handler,
        exception_method: 'comment',
        exception_default_value: '',
      }),
    },
    {
      dsl: snapshot({
        ...handler,
        outputs: { _ERROR: { value: 'Task has been canceled' } },
      }),
    },
    {
      dsl: {
        ...invalid,
        components: { ...invalid.components, [unrelated]: other },
      },
    },
  ]
  for (const patch of patches) {
    const session = turn(patch)
    assert.equal(extractSessionStatus(session), 'error', JSON.stringify(patch))
    assert.ok(buildSessionErrorSummary(session, traceItems))
    const log = buildSessionLogDetailViewModel({ session, traceItems })
    assert.equal(log.status, 'error')
    assert.equal(log.traceRun.status, 'error')
  }
  const canceled = turn({ errors: 'Task has been canceled' })
  assert.equal(extractSessionStatus(canceled), 'stopped')
  assert.equal(buildSessionErrorSummary(canceled, traceItems), undefined)
})

test('live trace requires a successful controller and workflow terminal before reporting recovery', () => {
  const step = {
    event: 'node_finished',
    data: { component_id: source, error: diagnostic },
  }
  const done = {
    event: 'workflow_finished',
    data: { outputs: { content: 'answered' } },
  }
  const base = {
    controllerStatus: AgentRuntimeStatus.SUCCESS,
    beginInputs: [],
    messages: [],
    traceItems,
    runtimeEvents: [step, done],
  }
  const log = buildLiveLogDetailViewModel(base)
  assert.equal(log.traceRun.status, 'success')
  assert.equal(log.traceRun.summary.errorCount, 1)
  for (const patch of [
    { runtimeEvents: [step] },
    { runtimeEvents: [step, { event: 'workflow_finished', data: {} }] },
    {
      runtimeEvents: [
        step,
        { event: 'workflow_finished', data: { outputs: { _ERROR: 'failed' } } },
      ],
    },
    { runtimeEvents: [done, step] },
    { runtimeEvents: [done, step, done] },
    {
      runtimeEvents: [
        step,
        { event: 'node_finished', data: { error: 'Task has been canceled' } },
        done,
      ],
    },
    {
      runtimeEvents: [
        step,
        { event: 'error', data: { error: 'failed' } },
        done,
      ],
    },
    {
      runtimeEvents: [
        step,
        { event: 'workflow_finished', data: { error: 'failed' } },
      ],
    },
    { controllerStatus: AgentRuntimeStatus.ERROR },
    { lastError: 'terminal failed' },
  ]) {
    assert.equal(
      buildLiveLogDetailViewModel({ ...base, ...patch }).traceRun.status,
      'error',
    )
  }
})
