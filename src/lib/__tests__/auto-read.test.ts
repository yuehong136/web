import assert from 'node:assert/strict'
import test from 'node:test'
import { autoReadStore, prepareAutoRead } from '../auto-read'

function audio(play: () => Promise<void>) {
  const sources: string[] = []
  const pause = test.mock.fn()
  Reflect.set(
    globalThis,
    'Audio',
    class {
      play = play
      pause = pause
      constructor(source: string) {
        sources.push(source)
      }
    },
  )
  return { sources, pause }
}
test.afterEach(() => {
  Reflect.deleteProperty(globalThis, 'Audio')
  autoReadStore.setState({ next: null })
})

// A browser that cannot decode the sample refuses it like one that is muted.
test('the silence is a whole WAV file', () => {
  const { sources } = audio(() => Promise.resolve())
  prepareAutoRead()
  const encoded = sources[0].replace('data:audio/wav;base64,', '')
  const file = Buffer.from(encoded, 'base64')
  assert.equal(file.toString('base64'), encoded)
  assert.equal(file.toString('latin1', 0, 4), 'RIFF')
  assert.equal(file.readUInt32LE(4), file.length - 8)
  assert.equal(file.toString('latin1', 36, 40), 'data')
  assert.equal(file.readUInt32LE(40), file.length - 44)
  assert.ok(file.subarray(44).every((sample) => sample === 0x80))
})

test('offers the answer with the audio that was allowed to play', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { pause } = audio(() => Promise.resolve())
  await prepareAutoRead().read('answer')
  assert.equal(autoReadStore.getState().next?.answerId, 'answer')
  assert.equal(pause.mock.callCount(), 1)
  // Nobody showed it.
  t.mock.timers.tick(3000)
  assert.equal(autoReadStore.getState().next, null)
})

test('offers nothing where the browser refuses sound', async () => {
  audio(() => Promise.reject(new DOMException('', 'NotAllowedError')))
  await prepareAutoRead().read('answer')
  assert.equal(autoReadStore.getState().next, null)
})
