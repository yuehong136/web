import { expect, it } from 'vitest'
import { readSkill } from '../skill-import'
const points = [
  { at: 0, x: 500, y: 500, zoom: 100 },
  { at: 10000, x: 500, y: 500, zoom: 124 },
]
const camera = {
  title: 'Test',
  id: 'private',
  keys: points,
  version: 'c0a36c86616bdc583c23b41de3d041b39764cf4e64251a770094fa30cf5864d3',
}
const pack = {
  schema_version: 'cairvo-skill/1',
  title: camera.title,
  recipe: { tool: 'camera/1', points },
}
const sheet = {
  schema_version: 'studio-exchange/1',
  fps: 24,
  package_id: 'private',
  clips: [{ camera: null }, { camera, media: 'not imported' }, { camera }],
}
it('extracts only the verified geometry of a repeated camera and includes its first shot', async () => {
  expect(await readSkill(JSON.stringify(sheet))).toEqual([
    { clip: 2, seed: pack },
  ])
  expect(await readSkill(JSON.stringify(pack))).toEqual([{ seed: pack }])
})
it('rejects mismatches, instructions, duplicate timing, unexpected payloads and excessive input', async () => {
  const stale = { ...camera, keys: [points[0], { ...points[1], zoom: 130 }] }
  for (const obj of [
    { ...pack, model_id: 'not portable' },
    { ...pack, recipe: { ...pack.recipe, script: 'do not execute' } },

    { ...sheet, fps: 25 },
    {
      ...pack,
      recipe: { tool: 'camera/1', points: [points[0], points[0], points[1]] },
    },
  ]) {
    await expect(readSkill(JSON.stringify(obj))).rejects.toThrow(
      'skill_file_invalid',
    )
  }
  await expect(
    readSkill(JSON.stringify({ ...sheet, clips: [{ camera: stale }] })),
  ).rejects.toThrow('skill_camera_mismatch')
  await expect(
    readSkill(JSON.stringify({ ...sheet, clips: [{ camera: null }] })),
  ).rejects.toThrow('skill_no_camera')
  await expect(readSkill('x'.repeat(8 * 1024 * 1024 + 1))).rejects.toThrow(
    'skill_file_large',
  )
})
