import { afterEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { jobs, type Receipt } from '@/api/creative-jobs'
import { sceneKeys } from '@/pages/creative/stage/scene-package'
import { receipt, space } from './studio-fixtures'

const ready: Receipt = {
  ...receipt,
  kind: 'package',
  model: null,
  items: [],
  bytes: 2048,
  sha256: '0'.repeat(64),
  scenes: {
    stage: 'complete',
    frames: 120,
    done: 1,
    total: 1,
    titled: true,
    movie_sha256: '1'.repeat(64),
    width: 960,
    height: 540,
  },
}
const title = { name: '岚', caption: '星引' }
afterEach(() => vi.restoreAllMocks())

it('keeps text out of the cache key and only restores the title of the requested job', async () => {
  const row = { ...ready, scene_title: title }
  const key = sceneKeys.title(space.owner, space.pid, row)
  expect(key).toContain(row.revision_id)
  expect(key).toContain(row.id)
  expect(key).not.toContain(title.name)
  expect(key).not.toEqual(sceneKeys.title('another', space.pid, row))
  const mock = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValueOnce(row)
    .mockResolvedValueOnce({ ...row, id: '2'.repeat(32) })
  expect((await jobs.get(space.pid, ready.id)).scene_title).toEqual(title)
  await expect(jobs.get(space.pid, ready.id)).rejects.toThrow()
  expect(mock).toHaveBeenCalledTimes(2)
})

it('accepts a summary without the title and rejects conflicting, malformed or unrelated details', async () => {
  const mock = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValueOnce({ items: [ready] })
  expect(
    (await jobs.list(space.pid, ready.revision_id))[0].scene_title,
  ).toBeUndefined()
  for (const item of [
    { ...ready, scene_title: null },
    { ...ready, scene_title: { ...title, name: '' } },
    { ...ready, scene_title: { ...title, caption: 'x'.repeat(41) } },
    {
      ...ready,
      scene_title: title,
      scenes: { ...ready.scenes, titled: false },
    },
    { ...receipt, scene_title: title },
  ]) {
    mock.mockResolvedValueOnce(item)
    await expect(jobs.get(space.pid, ready.id)).rejects.toMatchObject({
      status: 502,
    })
  }
})
