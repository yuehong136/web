import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client'
import { newId } from '@/api/creative'
import { newSecret, teamKeys, teams } from '@/api/creative-team'
import { guestReview, reviews } from '@/api/creative-reviews'
const person = { owner: 'active', pid: newId(), bid: newId() }
const access = { link: newId(), secret: newSecret() }
const moment = {
  title: 'Frame',
  width: 640,
  height: 360,
  frames: 60,
  updated_at: 'now',
  kind: 'review',
  state: 'open',
  serial: 1,
}
const guest = { ...moment, expires_at: 'later', alias: 'Post', feedback: true }
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, data }), {
    headers: { 'Content-Type': 'application/json' },
  })
test('a guest credential is sent only in a dedicated header, including media, never a key or referrer', async (t) => {
  const calls: { url: string; config: RequestInit }[] = []
  const sequence = [
    reply({ ...guest, notes: [] }),
    reply(guest),
    new Response('mp4', {
      headers: { 'Content-Type': 'video/mp4', 'Content-length': '3' },
    }),
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      calls.push({ url, config })
      return sequence.shift()
    },
  )
  const prior = await guestReview.room(access)
  assert.deepEqual((await guestReview.room(access, undefined, prior)).notes, [])
  assert.equal((await guestReview.media(access, 'review')).size, 3)
  assert.equal(calls.length, 3)
  assert.ok(
    !teamKeys
      .visitor(access.link, 'local-session')
      .join('/')
      .includes(access.secret),
  )
  for (const { url, config } of calls) {
    const headers = new Headers(config.headers)
    assert.equal(headers.get('X-Studio-Review'), access.secret)
    assert.equal(headers.has('Authorization'), false)
    assert.equal(config.credentials, 'omit')
    assert.equal(config.referrerPolicy, 'no-referrer')
    assert.equal(config.redirect, 'error')
    assert.equal(config.cache, 'no-store')
    assert.ok(!url.includes(access.secret))
    assert.ok(
      new URL(url).pathname.startsWith(
        '/api/v1/creative/screenings/' + access.link,
      ),
    )
  }
})
test('wrong version, malformed annotation and invalid guest state fail closed', async (t) => {
  const row = {
    ...moment,
    role: 'reviewer',
    decisions: [],
    notes: [],
    id: newId(),
    number: 3,
    revision_id: newId(),
    created_at: 'now',
  }
  const sequence = [
    reply(row),
    reply({ ...guest, notes: [{ body: 'x', start: 1, end: 5 }] }),
    reply({ ...guest, serial: 2 }),
  ]
  const stub = t.mock.method(globalThis, 'fetch', async () => sequence.shift())
  await assert.rejects(teams.info({ ...person, bid: '../x' }), APIError)
  await assert.rejects(
    guestReview.room({ ...access, secret: 'faulty' }),
    APIError,
  )
  assert.throws(
    () => guestReview.media({ ...access, secret: '' }, 'board'),
    APIError,
  )
  assert.equal(stub.mock.callCount(), 0)
  await assert.rejects(reviews.room(person, newId()), APIError)
  await assert.rejects(guestReview.room(access), APIError)
  await assert.rejects(guestReview.room(access), APIError)
})
test('a checkout is revision-bound and an unusable proxy snapshot is rejected', async (t) => {
  const rid = newId(),
    proof = newSecret()
  const data = {
    role: 'editor',
    project: 'Wave',
    branch: 'Sound',
    head: 2,
    members: [],
    checkout: { id: newId(), name: 'M', mine: true, expires_at: 'later' },
    server_time: 'now',
  }
  const stub = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      if (url.endsWith('/cut')) return reply({ branches: [] })
      assert.equal(new Headers(config.headers).get('if-match'), '"' + rid + '"')
      assert.equal(config.redirect, 'error')
      assert.equal(url.includes(proof), false)
      return reply(data)
    },
  )
  assert.deepEqual(
    await teams.lock(person, { action: 'acquire', proof }, rid),
    data,
  )
  await assert.rejects(teams.open(person), APIError)
  assert.equal(stub.mock.callCount(), 2)
})
