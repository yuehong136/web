import { afterEach, expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { teams, type TeamInfo } from '@/api/creative-team'
import { createLease } from '../use-team'

const scope = { owner: 'me', pid: newId(), bid: newId() }
const now = Date.UTC(2026, 0, 1)
const server = (id?: string): TeamInfo => ({
  role: 'editor',
  project: 'Waves',
  branch: 'Sea',
  head: 2,
  checkout: id
    ? {
        id,
        name: 'A',
        mine: true,
        expires_at: new Date(now + 120000).toISOString(),
      }
    : null,
  server_time: new Date(now).toISOString(),
  members: [],
})
afterEach(() => {
  vi.restoreAllMocks()
})
it('binds the proof to this tab and checkout, allowing for client clock skew', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 3 * 3600 * 1000)
  const first = createLease(),
    second = createLease()
  const id = newId()
  const post = vi.spyOn(teams, 'lock').mockResolvedValue(server(id))
  const snap = await first.run(scope, 'acquire', server(), newId())
  const secret = first.proof(snap)
  expect(secret).toHaveLength(64)
  expect(second.proof(snap)).toBeUndefined()
  expect(first.proof(server(newId()))).toBeUndefined()
  expect(
    first.proof({ ...snap!, checkout: { ...snap!.checkout!, mine: false } }),
  ).toBeUndefined()
  await expect(second.run(scope, 'release', snap, newId())).rejects.toThrow(
    'checkout_expired',
  )
  expect(post).toHaveBeenCalledTimes(1)
  await first.run(scope, 'renew', snap, newId())
  expect(post.mock.calls[1][1]).toEqual({
    action: 'renew',
    checkout_id: id,
    proof: secret,
  })
  clock.mockReturnValue(now + 3 * 3600 * 1000 + 120001)
  expect(first.proof(snap)).toBeUndefined()
  await expect(first.run(scope, 'renew', snap, newId())).rejects.toThrow(
    'checkout_expired',
  )
})
it('ignores renewal responses after release and never exposes the proof in a query snapshot', async () => {
  const id = newId()
  const lease = createLease()
  const late = Promise.withResolvers<TeamInfo>()
  const post = vi
    .spyOn(teams, 'lock')
    .mockResolvedValueOnce(server(id))
    .mockReturnValueOnce(late.promise)
    .mockResolvedValue(server())
  const snap = await lease.run(scope, 'acquire', server(), newId())
  const secret = lease.proof(snap)!
  const renewing = lease.run(scope, 'renew', snap, newId())
  await lease.run(scope, 'release', snap, newId())
  late.resolve(server(id))
  expect(await renewing).toBeUndefined()
  expect(lease.proof(snap)).toBeUndefined()
  expect(JSON.stringify(snap)).not.toContain(secret)
  expect(post.mock.calls[2][1]).toEqual({
    action: 'release',
    proof: secret,
    checkout_id: id,
  })
})
it('uses the same proof to recover a lost acquire response and rolls it after closing a session', async () => {
  const lease = createLease()
  const id = newId()
  const post = vi
    .spyOn(teams, 'lock')
    .mockRejectedValueOnce(new Error('lost'))
    .mockResolvedValue(server(id))
  const base = newId()
  await expect(lease.run(scope, 'acquire', server(), base)).rejects.toThrow(
    'lost',
  )
  await lease.run(scope, 'acquire', server(), base)
  expect(post.mock.calls[0][1]).toEqual(post.mock.calls[1][1])
  lease.reset()
  await lease.run(scope, 'acquire', server(), base)
  expect(post.mock.calls[2][1]).not.toEqual(post.mock.calls[0][1])
})
