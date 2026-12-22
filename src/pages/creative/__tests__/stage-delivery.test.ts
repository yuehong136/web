import { afterEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { jobs, type Receipt } from '@/api/creative-jobs'
import {
  sceneKeys,
  checkedDelivery,
} from '@/pages/creative/stage/scene-package'
import { emptyTake } from '@/pages/creative/stage/curves'
import { indexCut } from '@/pages/creative/timeline'
import { libraryOf } from '@/pages/creative/desk'
import { data, receipt, space } from './studio-fixtures'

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
  const key = sceneKeys.detail(space.owner, space.pid, row)
  expect(key).toContain(row.revision_id)
  expect(key).toContain(row.id)
  expect(key).not.toContain(title.name)
  expect(key).not.toEqual(sceneKeys.detail('another', space.pid, row))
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

const metrics = {
  clip: data.revision.document.clips[0].id,
  source_frames: 120,
  bones: 56,
  parts: 21,
  vertices: 69240,
  scanned: 69240,
  max_influences: 4,
  weight_error: 1.03e-7,
  picture: 'title' as const,
}
it('validates complete as well as sampled rigs and unambiguously binds evidence to an adopted clip', async () => {
  const [first] = indexCut(data.revision.document, libraryOf(data.assets)).video
  const segment = {
    ...first,
    clip: { ...first.clip, frames: 120, performance: emptyTake(120) },
  }
  const mock = vi.spyOn(apiClient, 'get')
  for (const scanned of [69240, 700]) {
    const info = { ...metrics, scanned }
    mock.mockResolvedValueOnce({
      ...ready,
      scene_title: title,
      scene_checks: [info],
    })
    const received = await jobs.get(space.pid, ready.id)
    expect(checkedDelivery(ready, received, [segment])).toEqual({
      title,
      checks: [info],
    })
    for (const change of [
      { id: 'e'.repeat(32) },
      { frames: 65 },
      { in_frame: 2 },
      { performance: emptyTake(55) },
    ]) {
      expect(() =>
        checkedDelivery(ready, received, [
          { ...segment, clip: { ...segment.clip, ...change } },
        ]),
      ).toThrow()
    }
    expect(() =>
      checkedDelivery({ ...ready, sha256: '3'.repeat(64) }, received, [
        segment,
      ]),
    ).toThrow()
  }
})

it('does not certify partial, unrelated or inconsistent evidence', async () => {
  const mock = vi.spyOn(apiClient, 'get')
  const row = { ...ready, scene_title: title, scene_checks: [metrics] }
  for (const bad of [
    { scene_checks: [] },
    { state: 'failed' },
    ...[
      { scanned: 69241 },
      { max_influences: 5 },
      { weight_error: 1 },
      { picture: 'copy' },
      { source_frames: 0 },
      { raw: 'untrusted' },
    ].map((change) => ({ scene_checks: [{ ...metrics, ...change }] })),
    {
      scenes: { ...ready.scenes, total: 2, done: 2 },
      scene_checks: [{ ...metrics, picture: 'copy' }, metrics],
    },
  ]) {
    mock.mockResolvedValueOnce({ ...row, ...bad })
    await expect(jobs.get(space.pid, ready.id)).rejects.toMatchObject({
      status: 502,
    })
  }
})

it('previews a title via a scoped POST with a bounded PNG response', async () => {
  const mock = vi.spyOn(apiClient, 'post').mockResolvedValueOnce(new Blob())
  const signal = new AbortController().signal
  await jobs.titlePreview(space.pid, ready.revision_id, title, signal)
  const [url, fields, config] = mock.mock.calls[0]
  expect(url).toBe(
    '/v1/creative/projects/' +
      space.pid +
      '/revisions/' +
      ready.revision_id +
      '/title-preview',
  )
  expect(fields).toEqual(title)
  expect(config?.signal).toBe(signal)
  expect(config?.cache).toBe('no-store')
  for (const [type, bytes] of [
    ['text/html', '5'],
    ['image/png', '5000000'],
    ['image/png', '21'],
  ]) {
    await expect(
      config!.readResponse!(
        new Response('image', {
          headers: { 'content-type': type, 'content-length': bytes },
        }),
        signal,
      ),
    ).rejects.toMatchObject({ status: 502 })
  }
  for (const [detail, message] of [
    ['font_unavailable', 'title_glyph_missing'],
    ['title_too_long', 'title_too_long'],
    ['private-user-value', 'title_proof_failed'],
  ]) {
    const json = JSON.stringify({ detail })
    const response = new Response(json, {
      status: 422,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-length': String(json.length),
      },
    })
    await expect(config!.readResponse!(response, signal)).rejects.toMatchObject(
      { message },
    )
  }
  const body = await config!.readResponse!(
    new Response('image', {
      headers: { 'content-type': 'image/png', 'content-length': '5' },
    }),
    signal,
  )
  expect(body).toMatchObject({ size: 5 })
})
