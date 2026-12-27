import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { apiClient, APIError } from '../client'
import { changeSessionTurn } from '../session-turn'
import { applyTurnChange, storedTurns } from '@/lib/chat/session-turn'
import { toChatMessages } from '@/pages/home/utils/chat-history'

const user = { role: 'user', id: 'q1', content: 'Q' }
const assistant = { role: 'assistant', id: 'q1', content: 'A' }
const original = globalThis.fetch
const path = '/api/v1/chats/app/sessions/session/messages/q1'
const calls: Array<{ method?: string; path: string; body: unknown }> = []
let result: unknown
beforeEach(() => {
  apiClient.setAuthToken('test-only')
  calls.length = 0
  globalThis.fetch = async (url, config) => {
    calls.push({
      method: config?.method,
      path: new URL(String(url)).pathname,
      body: config?.body && JSON.parse(String(config.body)),
    })
    return Response.json({ code: 0, data: result })
  }
})
afterEach(() => {
  apiClient.setAuthToken(null)
  globalThis.fetch = original
})

test('offers neither rating nor removal on an opening, orphaned answer, or repeated pair', () => {
  for (const history of [
    [assistant],
    [assistant, user],
    [user, { ...assistant, id: 'another' }],
    [user, assistant, user, assistant],
    [
      { ...user, id: '' },
      { ...assistant, id: '' },
    ],
    [
      { ...user, id: '../bad' },
      { ...assistant, id: '../bad' },
    ],
  ]) {
    assert(storedTurns(history).every((turn) => turn === undefined))
  }
})

test('preserves the server id behind distinct display ids and removes only the confirmed pair', async () => {
  const history = [
    { role: 'assistant', content: 'Welcome' },
    user,
    assistant,
    { ...user, id: 'q2' },
    { ...assistant, id: 'q2' },
  ]
  const messages = await toChatMessages({ messages: history })
  const turn = messages[2].turn!
  assert.equal(turn.id, 'q1')
  assert.notEqual(messages[2].id, turn.id)
  assert.equal(applyTurnChange(messages, { ...turn }, null), messages)
  const edited = applyTurnChange(messages, turn, { ...turn, thumbup: false })
  assert.equal(edited[2].turn?.thumbup, false)
  assert.equal(edited[4], messages[4])
  assert.deepEqual(applyTurnChange(messages, turn, null), [
    messages[0],
    messages[3],
    messages[4],
  ])
})

test('session edits confirm returned ids and rating values and send no delete payload', async () => {
  const session = { chat_id: 'app', id: 'session', messages: [user, assistant] }
  const down = { thumbup: false, feedback: 'Evidence is missing.' }
  const saved = { ...down, created_at: 1766640000.25 }
  result = { ...session, messages: [user, { ...assistant, ...saved }] }
  assert.deepEqual(await changeSessionTurn('app', 'session', 'q1', down), {
    id: 'q1',
    ...saved,
  })
  result = { ...session, messages: [user, { ...assistant, thumbup: true }] }
  assert.equal(
    (await changeSessionTurn('app', 'session', 'q1', { thumbup: true }))
      ?.thumbup,
    true,
  )
  result = { ...session, messages: [] }
  assert.equal(await changeSessionTurn('app', 'session', 'q1', null), null)
  assert.deepEqual(calls, [
    { method: 'PUT', path: path + '/feedback', body: down },
    { method: 'PUT', path: path + '/feedback', body: { thumbup: true } },
    { method: 'DELETE', path, body: undefined },
  ])
})

test('does not clear a turn on mismatched, malformed or unchanged session acknowledgements', async () => {
  for (result of [
    null,
    {},
    true,
    { chat_id: 'other', id: 'session', messages: [] },
    { chat_id: 'app', id: 'other', messages: [] },
    { chat_id: 'app', id: 'session', messages: [null] },
    { chat_id: 'app', id: 'session', messages: [user, assistant] },
  ]) {
    await assert.rejects(
      changeSessionTurn('app', 'session', 'q1', null),
      APIError,
    )
    await assert.rejects(
      changeSessionTurn('app', 'session', 'q1', { thumbup: true }),
      APIError,
    )
  }
})
