import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { continuity } from '@/api/creative-continuity'

const pid = '1'.repeat(32),
  mid = '2'.repeat(32)
test('load cited images only by mission, ordinal and exact content digest', async (t) => {
  const original = Uint8Array.of(255, 216, 255, 16, 255, 217)
  const sha256 = createHash('sha256').update(original).digest('hex')
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls++
    const { pathname, search } = new URL(url)
    assert.ok(
      pathname.endsWith(
        '/projects/' + pid + '/missions/' + mid + '/samples/12',
      ),
    )
    assert.equal(search, '?proof=' + sha256)
    const payload = original.slice()
    if (calls > 1) payload[3] = 18
    return new Response(payload, {
      headers: {
        'Content-Length': String(payload.length),
        'Content-Type': 'image/jpeg',
      },
    })
  })
  const sample = { image: 12, sha256 }
  const received = await continuity.citation(pid, mid, sample)
  assert.deepEqual(new Uint8Array(await received.arrayBuffer()), original)
  await assert.rejects(continuity.citation(pid, mid, sample))
  for (const invalid of [
    { image: 0, sha256 },
    { image: 13, sha256 },
    { image: 1, sha256: 'invalid' },
  ])
    await assert.rejects(continuity.citation(pid, mid, invalid))
  assert.equal(calls, 2)
})
