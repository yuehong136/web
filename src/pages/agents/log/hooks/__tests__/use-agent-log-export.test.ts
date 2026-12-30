import assert from 'node:assert/strict'
import test from 'node:test'
import { AgentCanvasCategory, AgentCanvasType } from '@/types/agent'
import { AGENT_LOG_CSV_COLUMNS } from '../../constants'
import {
  buildAgentLogCsv,
  buildAgentLogCsvFilename,
  escapeCsvCell,
} from '../use-agent-log-export'

test('buildAgentLogCsv emits the exact header columns', () => {
  const csv = buildAgentLogCsv({
    canvasId: 'canvas-1',
    sessions: [],
  })

  assert.equal(csv, AGENT_LOG_CSV_COLUMNS.join(','))
})

test('buildAgentLogCsv derives error summary and row fields', () => {
  const csv = buildAgentLogCsv({
    canvasId: 'canvas-1',
    agent: {
      id: 'canvas-1',
      title: '客服 Agent',
      description: '',
      canvas_type: AgentCanvasType.AGENT,
      canvas_category: AgentCanvasCategory.AGENT,
      create_time: 0,
      update_time: 0,
      user_id: 'u1',
      permission: 'me',
      dsl: {
        graph: { nodes: [], edges: [] },
        components: {},
        history: [],
        messages: [],
        reference: [],
        globals: {},
        retrieval: [],
      },
    },
    sessions: [
      {
        id: 's1',
        name: 'Different title',
        canvas_id: 'canvas-1',
        errors: 'tool failed',
        source: 'explore',
        round: 2,
        duration: 1200,
        tokens: 42,
        message_count: 2,
        messages: [
          { role: 'user', content: 'hello' },
          { role: 'assistant', content: 'world' },
        ],
        create_date: '2026-04-01T00:00:00Z',
        update_date: '2026-04-01T00:01:00Z',
      },
    ],
  })

  assert.match(csv, /tool failed/)
  assert.match(csv, /s1,Different title,canvas-1/)
  assert.match(csv, /客服 Agent/)
  assert.match(csv, /失败/)
})

test('buildAgentLogCsv writes times with their zone', () => {
  const columns = (session: object) => {
    const csv = buildAgentLogCsv({
      canvasId: 'canvas-1',
      sessions: [{ id: 's1', ...session }],
    })
    const [header, row] = csv.split('\n').map((line) => line.split(','))
    return ['create_time', 'update_time'].map(
      (name) => row[header.indexOf(name)],
    )
  }
  // The dates are in UTC, which they do not say.
  const dates = {
    create_date: '2026-03-31T16:30:00.250000',
    update_date: '2026-03-31T16:31:00',
  }
  const expected = ['2026-03-31T16:30:00.250Z', '2026-03-31T16:31:00.000Z']
  assert.deepEqual(columns(dates), expected)
  // As the list on screen, whatever the server's clock has written.
  assert.deepEqual(
    columns({
      create_date: '2026-04-01T00:30:00',
      update_date: '2026-04-01T00:31:00',
      create_time: Date.parse(expected[0]),
      update_time: Date.parse(expected[1]),
    }),
    expected,
  )
  assert.deepEqual(columns({}), ['', ''])
})

test('buildAgentLogCsv reads version_title from each session', () => {
  const csv = buildAgentLogCsv({
    canvasId: 'canvas-1',
    sessions: [
      {
        id: 's1',
        version_title: 'tenant_客服 Agent_2026-04-01 00:00:00',
      },
      {
        id: 's2',
        version_title: 'tenant_客服 Agent_2026-04-02 09:30:00',
      },
    ],
  })

  assert.match(csv, /tenant_客服 Agent_2026-04-01 00:00:00/)
  assert.match(csv, /tenant_客服 Agent_2026-04-02 09:30:00/)
})

test('escapeCsvCell escapes commas quotes and newlines', () => {
  assert.equal(escapeCsvCell('a,b'), '"a,b"')
  assert.equal(escapeCsvCell('a"b'), '"a""b"')
  assert.equal(escapeCsvCell('a\nb'), '"a\nb"')
})

test('buildAgentLogCsvFilename uses canvas id and date', () => {
  assert.equal(
    buildAgentLogCsvFilename('canvas-1', new Date('2026-04-05T12:00:00Z')),
    'agent-sessions-canvas-1-2026-04-05.csv',
  )
})

test('the conversation column preserves all visible turns, including an unabridged multi-line answer', () => {
  const long = '答'.repeat(320)
  const csv = buildAgentLogCsv({
    canvasId: 'agent',
    roleLabels: { user: '用户', assistant: '助手' },
    sessions: [
      {
        id: 'one',
        round: 2,
        messages: [
          { role: 'assistant', content: '欢迎' },
          { role: 'user', content: 'a,b "quoted"\r\nquestion' },
          { role: 'assistant', content: '<think>private reasoning</think>ok' },
          { role: 'system', content: 'private instructions' },
          { role: 'tool', content: 'private tool args' },
          { role: 'user', content: '<think>literal user text</think>' },
          {
            role: 'assistant',
            content: long,
            files: [{ url: 'private file' }],
            downloads: [{ link: 'private download' }],
          },
        ],
      },
    ],
  })
  assert.equal(
    csv.split('\n')[0],
    'id,session_title,canvas_id,agent_title,user_id,source,status,round,duration,tokens,message_count,error_summary,latest_query,latest_output_summary,create_time,update_time,version_title,conversation_detail',
  )
  assert.ok(csv.includes('答'.repeat(200) + '...'))
  assert.ok(
    csv.endsWith(
      '"助手: 欢迎\n用户: a,b ""quoted""\r\nquestion\n助手: ok\n用户: <think>literal user text</think>\n助手: ' +
        long +
        '"',
    ),
  )
  assert.doesNotMatch(csv, /private/)
})

test('structured messages export only visible content and retain empty turns', () => {
  const csv = buildAgentLogCsv({
    canvasId: 'agent',
    sessions: [
      {
        id: 'one',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'question' },
              { type: 'image_url', image_url: 'private image' },
            ],
          },
          { role: 'assistant', content: null },
          { role: 'user', content: 'again' },
          {
            role: 'assistant',
            content: {
              answer: [
                { type: 'output_text', text: 'visible' },
                { type: 'thinking', text: 'private analysis' },
                { type: 'tool_call', content: 'private tool' },
              ],
              prompt: 'private prompt',
            },
          },
        ],
      },
    ],
  })
  assert.ok(
    csv.endsWith(
      '"User: question\nAssistant: \nUser: again\nAssistant: visible"',
    ),
  )
  assert.doesNotMatch(csv, /private/)
  assert.doesNotMatch(
    buildAgentLogCsv({
      canvasId: 'agent',
      sessions: [
        {
          id: 'thinking',
          messages: [{ role: 'assistant', content: '<think>private' }],
        },
      ],
    }),
    /private/,
  )
})

test('log exports ignore the retired singular message field', () => {
  const csv = buildAgentLogCsv({
    canvasId: 'agent',
    sessions: [
      {
        id: 'old',
        message: [{ role: 'assistant', content: 'private legacy data' }],
      },
    ],
  })

  assert.doesNotMatch(csv, /private legacy data/)
})
