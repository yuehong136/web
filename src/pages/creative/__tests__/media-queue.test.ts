import { expect, it } from 'vitest'
import { readStudioMedia } from '@/api/creative-media-queue'

it('limits concurrent layers, withdraws unmounted queries and frees slots on a failed read', async () => {
  const gate = Promise.withResolvers<void>()
  const controllers = Array.from({ length: 48 }, () => new AbortController())
  const calls: number[] = []
  let active = 0,
    peak = 0
  const pending = controllers.map(({ signal }, index) =>
    readStudioMedia(signal, async () => {
      calls.push(index)
      active++
      peak = Math.max(peak, active)
      await gate.promise
      active--
      if (!index) throw Error('mock failure')
      return index
    }),
  )
  const results = Promise.allSettled(pending)
  controllers[1].abort()
  await Promise.resolve()
  await Promise.resolve()
  expect(calls).toEqual([0, 2, 3, 4])
  controllers[16].abort()
  gate.resolve()
  const done = await results
  expect(peak).toBe(4)
  expect(calls).not.toContain(16)
  expect(done.filter((o) => o.status === 'rejected')).toHaveLength(3)
  expect(done.at(-1)).toEqual({ status: 'fulfilled', value: 47 })
})
