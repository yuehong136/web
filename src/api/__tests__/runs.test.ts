import assert from 'node:assert/strict'
import test, { afterEach, beforeEach } from 'node:test'
import { STORAGE_KEYS } from '@/constants'
import { APIError, apiClient } from '../client'
import { runsAPI } from '../runs'

const ORIGIN = 'https://pilot.example:8443'
const originals = {
  fetch: globalThis.fetch,
  location: Object.getOwnPropertyDescriptor(globalThis, 'location'),
  storage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
}
let requests: { url: string; init: RequestInit }[] = []
let answer: () => Response

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
const refused = (status: number, code: string, details = {}) =>
  json(status, { error: { code, message: 'x', trace_id: 't', details } })
const define = (name: string, value: unknown) =>
  Object.defineProperty(globalThis, name, { configurable: true, value })

beforeEach(() => {
  requests = []
  const kept = new Map<string, string>([[STORAGE_KEYS.AUTH_TOKEN, 'token-1']])
  define('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  })
  define('location', new URL(`${ORIGIN}/agent/a1/runs`))
  apiClient.setAuthToken('token-1')
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    requests.push({ url, init })
    return answer()
  }) as typeof globalThis.fetch
})
afterEach(() => {
  globalThis.fetch = originals.fetch
  for (const [name, value] of [
    ['location', originals.location],
    ['localStorage', originals.storage],
  ] as const)
    if (value) Object.defineProperty(globalThis, name, value)
    else Reflect.deleteProperty(globalThis, name)
})

const failure = (work: Promise<unknown>) =>
  work.then(
    () => assert.fail('expected a failure'),
    (error: unknown) => {
      assert.ok(error instanceof APIError)
      return error
    },
  )

test('every request goes to this page’s origin without cookies', async () => {
  const signal = new AbortController().signal
  answer = () => json(200, { runs: [], more: false })
  await runsAPI.list('a1', { before: 'r9', limit: 20 })
  answer = () => json(200, { events: [], cursor: 3 })
  await runsAPI.events('r1', 3, signal)
  answer = () => new Response('', { status: 200 })
  await runsAPI.stream('r1', 3, signal)
  answer = () => json(202, { run: { id: 'r1' } })
  await runsAPI.deliver('/r1:cancel', 'key', { reason_code: 'user_requested' })
  assert.deepEqual(
    requests.map(({ url }) => url),
    [
      `${ORIGIN}/api/v2/runs?agent_id=a1&before=r9&limit=20`,
      `${ORIGIN}/api/v2/runs/r1/events?after=3&limit=200`,
      `${ORIGIN}/api/v2/runs/r1/stream?after=3`,
      `${ORIGIN}/api/v2/runs/r1:cancel`,
    ],
  )
  for (const { init } of requests) {
    assert.equal(init.credentials, 'omit')
    const headers = new Headers(init.headers)
    assert.equal(headers.get('authorization'), 'Bearer token-1')
  }
  const last = new Headers(requests[3].init.headers)
  assert.equal(last.get('idempotency-key'), 'key')
  assert.equal(requests[3].init.body, '{"reason_code":"user_requested"}')
})

test('a refusal keeps its code and details on both ways', async () => {
  answer = () =>
    refused(422, 'RUN_OPERATION_UNSUPPORTED', { reason: 'form_required' })
  for (const work of [
    runsAPI.target('a1'),
    runsAPI.events('r1', 0, new AbortController().signal),
  ]) {
    const error = await failure(work)
    assert.equal(error.code, 'RUN_OPERATION_UNSUPPORTED')
    assert.deepEqual(error.details, { reason: 'form_required' })
  }
})

test('the start page of a site without runs is not an answer', async () => {
  answer = () =>
    new Response('<!doctype html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    })
  assert.equal((await failure(runsAPI.target('a1'))).code, 'INVALID_RESPONSE')
  answer = () => json(404, { detail: 'Not Found' })
  assert.equal((await failure(runsAPI.target('a1'))).status, 404)
  define('location', new URL('app://bundle/index.html'))
  const before = requests.length
  assert.equal((await failure(runsAPI.target('a1'))).code, 'RUNS_NOT_SERVED')
  assert.equal(requests.length, before)
})

test('watching with an ended session does not sign the page out', async () => {
  answer = () => refused(401, 'AUTHENTICATION_REQUIRED')
  const signal = new AbortController().signal
  assert.equal((await failure(runsAPI.stream('r1', 0, signal))).status, 401)
  assert.equal(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN), 'token-1')
  assert.equal((await failure(runsAPI.list('a1'))).status, 401)
  assert.equal(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN), 'token-1')
  // What the person does themselves takes the way of every other request.
  await failure(runsAPI.ticket())
  assert.equal(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN), null)
})
