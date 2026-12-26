import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '@/api/client-types'
import { RunCommand, UnconfirmedCommand, type CommandAPI } from '../command'
import type { Receipt, Reservation, RunResult } from '../contract.generated'

const lost = () => new APIError(0, 'NETWORK_ERROR', 'offline')
const pending = () =>
  new APIError(503, 'RUN_CONTROL_PLANE_UNAVAILABLE', 'pending', {
    reason: 'request_outcome_pending',
  })
const receipt = (
  next_action: Receipt['next_action'],
  run_id?: string,
): Receipt => ({
  first_use_until: '',
  replay_until: '',
  server_time: '',
  operation: 'message',
  request_ref: 'ref',
  status: 'reserved',
  next_action,
  run_id,
})
const result = (id = 'run1'): RunResult => ({
  run: { id, status: 'queued', version: 2 },
})

/** Each entry answers one call; an error is thrown. The last one repeats. */
function server(plan: {
  ticket?: (string | Error)[]
  reserve?: (Reservation | Error)[]
  deliver?: (RunResult | Error)[]
  receipt?: (Receipt | Error)[]
}) {
  const calls: string[] = []
  const answer = <T>(name: string, given: (T | Error)[], detail: string) => {
    const before = calls.filter((call) => call.startsWith(name)).length
    calls.push(`${name} ${detail}`)
    const value = given[Math.min(before, given.length - 1)]
    return value instanceof Error
      ? Promise.reject(value)
      : Promise.resolve(value)
  }
  const reservation = { ...receipt('recover_original'), request_key: 'key' }
  const api: CommandAPI = {
    ticket: async () => ({
      reservation: await answer('ticket', plan.ticket ?? ['ticket1'], ''),
    }),
    reserve: (ticket) =>
      answer('reserve', plan.reserve ?? [reservation], ticket),
    deliver: (path, key, body) =>
      answer(
        'deliver',
        plan.deliver ?? [result()],
        `${path}|${key}|${JSON.stringify(body)}`,
      ),
    receipt: (ref, operation) =>
      answer(
        'receipt',
        plan.receipt ?? [receipt('observe')],
        `${ref} ${operation}`,
      ),
  }
  const count = (name: string) =>
    calls.filter((call) => call.startsWith(name)).length
  return { api, calls, count, reservation }
}

const command = (api: CommandAPI) =>
  new RunCommand(
    '',
    {
      operation: 'message',
      history_revision: 0,
      target: { type: 'multirag.canvas', mode: 'published', id: 'agent1' },
    },
    {
      operation: 'message',
      history_revision: 0,
      target: { type: 'multirag.canvas', mode: 'published', id: 'agent1' },
      input: { parts: [{ type: 'text', text: 'hello' }] },
    },
    api,
    async () => {},
  )

test('a command takes one key and is delivered once', async () => {
  const { api, count } = server({})
  const sent = command(api)
  assert.equal((await sent.run()).runId, 'run1')
  // A second press of the same button is the same command.
  assert.equal((await sent.run()).runId, 'run1')
  assert.deepEqual(
    ['ticket', 'reserve', 'deliver', 'receipt'].map(count),
    [1, 1, 1, 0],
  )
})

test('a lost reply is looked up and not sent again', async () => {
  const { api, count } = server({
    deliver: [lost()],
    receipt: [lost(), pending(), receipt('observe', 'run7')],
  })
  assert.deepEqual(await command(api).run(), { runId: 'run7' })
  assert.deepEqual([count('deliver'), count('receipt')], [1, 3])
})

test('a request that never arrived is repeated word for word', async () => {
  const { api, calls } = server({
    deliver: [lost(), result('run2')],
    receipt: [receipt('recover_original')],
  })
  assert.equal((await command(api).run()).runId, 'run2')
  const sent = calls.filter((call) => call.startsWith('deliver'))
  assert.equal(sent.length, 2)
  assert.equal(sent[0], sent[1])
  assert.equal(calls.filter((call) => call.startsWith('ticket')).length, 1)
})

test('an unknown outcome stays one command until it is known', async () => {
  const { api, count } = server({
    deliver: [lost()],
    receipt: [...Array<Error>(8).fill(pending()), receipt('observe', 'run3')],
  })
  const sent = command(api)
  await assert.rejects(sent.run(), UnconfirmedCommand)
  assert.equal(sent.mayHaveHappened, true)
  assert.equal((await sent.run()).runId, 'run3')
  assert.equal(sent.mayHaveHappened, false)
  assert.deepEqual([count('ticket'), count('deliver')], [1, 1])
})

test('a refusal is final and leaves nothing behind', async () => {
  const { api, count } = server({
    deliver: [new APIError(422, 'RUN_OPERATION_UNSUPPORTED', 'no', {})],
  })
  const sent = command(api)
  await assert.rejects(sent.run(), { code: 'RUN_OPERATION_UNSUPPORTED' })
  assert.equal(sent.mayHaveHappened, false)
  assert.equal(count('receipt'), 0)
})

test('a key that was sealed unused can never take effect', async () => {
  const { api } = server({
    deliver: [lost()],
    receipt: [receipt('confirm_new_intent')],
  })
  const sent = command(api)
  await assert.rejects(sent.run(), { code: 'REQUEST_KEY_CLOSED' })
  assert.equal(sent.mayHaveHappened, false)
})

test('a lost reservation is repeated with the same ticket', async () => {
  const plan = server({})
  const { api, calls } = server({ reserve: [lost(), plan.reservation] })
  await command(api).run()
  assert.deepEqual(
    calls.filter((call) => !call.startsWith('deliver')),
    ['ticket ', 'reserve ticket1', 'reserve ticket1'],
  )
})

test('nothing was started when no key could be had', async () => {
  const { api, count } = server({ ticket: [lost()] })
  const sent = command(api)
  await assert.rejects(sent.run(), { code: 'NETWORK_ERROR' })
  assert.equal(sent.mayHaveHappened, false)
  assert.deepEqual([count('ticket'), count('deliver')], [3, 0])
})

test('a command about a run knows the run when only its receipt is left', async () => {
  const { api } = server({ deliver: [lost()], receipt: [receipt('observe')] })
  const cancel = new RunCommand(
    '/run9:cancel',
    { operation: 'cancel', run_id: 'run9' },
    { reason_code: 'user_requested' },
    api,
    async () => {},
  )
  assert.deepEqual(await cancel.run(), { runId: 'run9' })
})
