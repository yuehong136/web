import assert from 'node:assert/strict'
import test from 'node:test'
import { agentAPI } from '@/api/agent'
import { AgentLogStatus } from '../../types'
import {
  buildAgentSessionServerParams,
  buildNextAgentLogSearchParams,
  filterAgentLogSessions,
  hasLocalLogFilters,
  fetchMatchingAgentLogs,
  pageAgentLogs,
  readAgentLogParams,
} from '../use-agent-log-list'

test('readAgentLogParams maps URL filters and server params strip client status', () => {
  const params = readAgentLogParams(
    new URLSearchParams(
      'canvas=a1&status=err&from=2026-04-01&to=2026-04-30&page=3&pageSize=24',
    ),
  )

  assert.equal(params.status, AgentLogStatus.ERR)
  assert.deepEqual(buildAgentSessionServerParams(params), {
    page: 3,
    page_size: 24,
    keywords: '',
    from_date: '2026-04-01',
    to_date: '2026-04-30',
    orderby: 'update_time',
    desc: true,
  })
})

test('buildNextAgentLogSearchParams resets page on non-page changes', () => {
  const next = buildNextAgentLogSearchParams(
    new URLSearchParams('canvas=a1&page=4&status=ok'),
    { keywords: 'foo' },
  )

  assert.equal(next.get('keywords'), 'foo')
  assert.equal(next.get('page'), '1')
  assert.equal(next.get('status'), 'ok')
})

test('resizing a filtered log page starts at the first server page', () => {
  const current = new URLSearchParams(
    'canvas=a1&status=err&keywords=foo&page=3&pageSize=12',
  )
  const next = buildNextAgentLogSearchParams(current, { pageSize: 48 })
  const params = readAgentLogParams(next)
  assert.equal(params.page, 1)
  assert.equal(params.pageSize, 48)
  assert.equal(params.status, 'err')
  assert.equal(params.keywords, 'foo')
  assert.equal(params.canvas, 'a1')
  assert.equal(current.get('page'), '3')
  assert.equal(
    buildNextAgentLogSearchParams(current, { pageSize: 24, page: 2 }).get(
      'page',
    ),
    '2',
  )
})

test('buildNextAgentLogSearchParams keeps filters when only page changes', () => {
  const next = buildNextAgentLogSearchParams(
    new URLSearchParams('canvas=a1&page=1&status=err&keywords=foo'),
    { page: 2 },
  )

  assert.equal(next.get('page'), '2')
  assert.equal(next.get('status'), 'err')
  assert.equal(next.get('keywords'), 'foo')
})

test('filterAgentLogSessions applies client-side status filtering', () => {
  const sessions = [
    { id: 'ok', messages: [{ role: 'assistant', content: 'done' }] },
    { id: 'err', errors: 'failed', messages: [] },
    { id: 'run', status: 'running', messages: [] },
  ]

  assert.deepEqual(
    filterAgentLogSessions(sessions, { status: AgentLogStatus.ERR }).map(
      (s) => s.id,
    ),
    ['err'],
  )
  assert.deepEqual(
    filterAgentLogSessions(sessions, { status: AgentLogStatus.RUN }).map(
      (s) => s.id,
    ),
    ['run'],
  )
})

test('log user filtering keeps full sessions and paginates matching rows only', async (t) => {
  const params = readAgentLogParams(
    new URLSearchParams(
      'canvas=demo&user=alice&source=agent&status=ok&page=2&pageSize=1',
    ),
  )
  const session = {
    id: 'first',
    exp_user_id: 'alice',
    status: 'success',
    source: 'agent',
    messages: [{ role: 'assistant', content: 'hello' }],
  }
  const request = t.mock.method(agentAPI, 'fetchSessions', async () => ({
    sessions: [
      session,
      { ...session, id: 'other', user_id: 'alice', exp_user_id: 'bob' },
      { ...session, id: 'API', source: 'api' },
      { ...session, id: 'bad', status: 'error' },
      { ...session, id: 'last' },
    ],
    total: 5,
  }))
  const filtered = await fetchMatchingAgentLogs('demo', params)
  assert.equal(request.mock.calls.length, 1)
  const [id, query, options] = request.mock.calls[0].arguments
  assert.equal(id, 'demo')
  assert.ok(query)
  assert.equal('exp_user_id' in query, false)
  assert.deepEqual(options, { allPages: true })
  const page = pageAgentLogs(filtered, params)
  assert.equal(page.total, 2)
  assert.deepEqual(
    page.sessions.map((row) => row.id),
    ['last'],
  )
  assert.equal(page.sessions[0].messages?.[0].content, 'hello')
  assert.deepEqual(pageAgentLogs(filtered, { page: 3, pageSize: 1 }), {
    sessions: [],
    total: 2,
  })
})

test('user log filtering requires the messages field on full sessions', async (t) => {
  const params = readAgentLogParams(
    new URLSearchParams('canvas=demo&user=alice'),
  )
  t.mock.method(agentAPI, 'fetchSessions', async () => ({
    sessions: [{ id: 'first', exp_user_id: 'alice', message: [] }],
    total: 1,
  }))
  await assert.rejects(
    fetchMatchingAgentLogs('demo', params),
    /Missing session messages/,
  )
})

test('status and source alone collect all matching sessions before paginating', async (t) => {
  const params = readAgentLogParams(
    new URLSearchParams('canvas=demo&status=err&page=2&pageSize=1'),
  )
  const rows = Array.from({ length: 102 }, (_, i) => ({
    id: String(i + 1),
    source: i < 100 ? 'editor' : 'explore',
    status: i < 100 ? 'running' : 'failed',
    messages: [],
  }))
  t.mock.method(agentAPI, 'fetchSessions', async () => ({
    sessions: rows,
    total: rows.length,
  }))
  for (const filters of [
    params,
    { ...params, source: 'explore', status: AgentLogStatus.ALL },
  ]) {
    assert.equal(hasLocalLogFilters(filters), true)
    const matches = await fetchMatchingAgentLogs('demo', filters)
    const page = pageAgentLogs(matches, filters)
    assert.equal(page.total, 2)
    assert.equal(page.sessions[0]?.id, '102')
  }
  assert.equal(
    hasLocalLogFilters({ ...params, status: AgentLogStatus.ALL }),
    false,
  )
  const next = buildNextAgentLogSearchParams(
    new URLSearchParams('canvas=demo&sessionId=stale&page=3'),
    { source: 'explore' },
  )
  assert.equal(next.has('sessionId'), false)
})
