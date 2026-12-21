import test from 'node:test'
import assert from 'node:assert/strict'
import { APIError } from '@/api/client'
import { newId } from '@/api/creative'
import { briefs, type BriefSelection } from '@/api/creative-brief'
const scope = { owner: 'director', bid: newId(), pid: newId() }
const room = { id: newId(), revision_id: newId() }
const req: BriefSelection = {
  notes: [newId(), newId()],
  model_id: newId(),
  language: 'zh',
  serial: 7,
}
const quote = {
  ...req,
  proof: newId() + newId(),
  review_id: room.id,
  revision_id: room.revision_id,
  dispatches: 0,
  estimate_micros: 9300,
  previous: null,
  previous_state: null,
  max_output: 2000,
  model: 'Camera',
}
const received = {
  ...quote,
  id: newId(),
  parent_id: null,
  state: 'queued',
  created_at: 'now',
  cost_usd: null,
  price_source: null,
  tokens: null,
  error: null,
  tasks: [],
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, data }), {
    headers: { 'content-type': 'application/json' },
  })
test('only binds the previewed notes and proof and rejects reordered or unrelated results', async (t) => {
  const seq = [
    reply(quote),
    reply(received),
    reply({ ...quote, notes: [...quote.notes].reverse() }),
    reply({
      items: [
        {
          ...received,
          state: 'complete',
          tasks: [
            {
              department: 'picture',
              note_id: req.notes[1],
              action: 'test',
              check: '',
            },
          ],
        },
      ],
    }),
    reply({ items: [{ ...received, revision_id: newId() }] }),
  ]
  const calls: RequestInit[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (_url: string, init: RequestInit) => {
      calls.push(init)
      return seq.shift()
    },
  )
  const p = await briefs.quote(scope, room, req)
  const key = newId()
  const task = await briefs.start(scope, room, p, key)
  assert.equal(task.id, received.id)
  assert.deepEqual(JSON.parse(String(calls[1].body)), {
    selection: req,
    proof: p.proof,
    previous: null,
    confirm_one_call: true,
  })
  assert.equal(new Headers(calls[1].headers).get('Idempotency-Key'), key)
  await assert.rejects(
    briefs.start(scope, { ...room, id: newId() }, p, newId()),
    APIError,
  )
  await assert.rejects(briefs.quote(scope, room, req), APIError)
  await assert.rejects(briefs.list(scope, room), APIError)
  await assert.rejects(briefs.list(scope, room), APIError)
  assert.equal(calls.length, 5)
})
