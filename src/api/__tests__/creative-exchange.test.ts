import assert from 'node:assert/strict'
import test from 'node:test'
import { newId } from '@/api/creative'
import { exchange, readReturn } from '@/api/creative-exchange'
import { jobs } from '@/api/creative-jobs'

const scope = { owner: 'artist', pid: newId(), bid: newId() }
const revision = newId()
const placement = { id: newId(), start: 0, in_frame: 2, frames: 48 }
const result = {
  schema_version: 'studio-return/1',
  package_id: newId(),
  revision_id: revision,
  exchange_sha256: 'f'.repeat(64),
  fps: 24,
  clips: [placement],
}
const file = (data: unknown) =>
  new File([JSON.stringify(data)], 'returned.json')
test('the return boundary accepts only a bounded picture edit, never arbitrary media or project fields', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected network')
  })
  assert.deepEqual(await readReturn(file(result)), result)
  for (const invalid of [
    new File(['x'.repeat(1048577)], 'large.json'),
    new File(['{}'], 'kit.zip'),
    new File(['{broken'], 'broken.json'),
    file({ ...result, fps: 30 }),
    file({ ...result, source: 'file:///media' }),
    file({ ...result, clips: [{ ...placement, frames: 0 }] }),
    file({ ...result, clips: [{ ...placement, locked: false }] }),
    file({ ...result, clips: [{ ...placement, start: 0.5 }] }),
    file({ ...result, clips: Array(2049).fill(placement) }),
    file({ ...result, exchange_sha256: 'invalid' }),
  ])
    await assert.rejects(
      exchange.preview(scope, revision, invalid),
      /exchange_file/,
    )
  assert.equal(fetch.mock.callCount(), 0)
})
test('the return preview is scoped to the branch and editor base without an implicit commit', async (t) => {
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, config: RequestInit) => {
      assert.ok(
        String(url).endsWith(
          '/creative/team/' + scope.pid + '/' + scope.bid + '/exchange',
        ),
      )
      assert.equal(
        new Headers(config.headers).get('if-match'),
        '"' + revision + '"',
      )
      assert.deepEqual(JSON.parse(String(config.body)), result)
      return new Response(JSON.stringify({ code: 0, data: {} }), {
        headers: { 'Content-Type': 'application/json' },
      })
    },
  )
  await assert.rejects(
    exchange.preview(scope, revision, file(result)),
    /invalid_document/,
  )
  assert.equal(fetch.mock.callCount(), 1)
})
test('reference camera maps are limited to the editor package request', async (t) => {
  const cameras = { [placement.id]: newId() }
  const sent: unknown[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (_url: string, config: RequestInit) => {
      sent.push(JSON.parse(String(config.body)))
      return new Response(JSON.stringify({ code: 0, data: {} }), {
        headers: { 'Content-Type': 'application/json' },
      })
    },
  )
  for (const kind of ['package', 'review'] as const) {
    await assert.rejects(
      jobs.request(
        scope.pid,
        kind,
        { revision_id: revision, exchange: { cameras } },
        newId(),
      ),
      /invalid_document/,
    )
  }
  assert.deepEqual(sent, [
    { kind: 'package', revision_id: revision, exchange: { cameras } },
    { kind: 'review', revision_id: revision },
  ])
})
