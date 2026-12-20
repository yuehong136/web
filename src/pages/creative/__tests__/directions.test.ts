import { expect, it } from 'vitest'
import { newId } from '@/api/creative'
import type { ShootModel } from '@/api/creative-shoots'
import { issue, money, selectRoute, subjects, submission } from '../direction'
import { resizeKeys } from '../take-window'
import { createShoot } from '../shoot-store'
import { alternate, caps, library, rev } from './studio-fixtures'

const model = (routes: ShootModel['routes']): ShootModel => ({
  id: newId(),
  provider: 'test',
  instance: 'one',
  name: 'trial',
  routes,
})
const [image, video, agent, alt] = [
  model(['whole', 'mask', 'markup']),
  model(['pair', 'references']),
  model(['ideas']),
  model(['whole']),
]
const models = [image, video, agent, alt]
const source = subjects(rev, caps, library)[0]
it('selects only available operations and keeps hidden instructions, reference roles and overlay notes out of other calls', () => {
  const store = createShoot(source, 3, models)
  const get = store.getState,
    set = store.setState
  get().samplePatch({ prompt: 'Show sails' })
  const box = {
    kind: 'box' as const,
    points: [
      { x: 500, y: 500 },
      { x: 7500, y: 3800 },
    ],
    width: 30,
    note: 'no boats',
  }
  set({ editMode: 'mask', feather: 3, editRefs: [alternate.id] })
  get().ink([box])
  const send = () => submission(get(), source, rev, models, 'zh')
  expect(send()).toMatchObject({
    model_id: image.id,
    marks: [box],
    feather: 3,
    reference_ids: [alternate.id],
  })
  const ideas = submission(get(), source, rev, models, 'en', 'ideas')
  expect(ideas).toMatchObject({
    marks: [],
    mode: 'whole',
    model_id: agent.id,
    reference_ids: [],
    language: 'en',
  })
  set({ operation: 'motion', maskMotion: true })
  expect(issue(send(), get(), source, models)).toBe('needEnd')
  set({ last: alternate.id })
  expect(send()).toMatchObject({
    marks: [{ ...box, note: '' }],
    reference_ids: [],
    last_id: alternate.id,
  })
  expect(issue(send(), get(), source, models)).toBeUndefined()
  set({ role: 'references', motionRefs: [alternate.id] })
  expect(send()).toMatchObject({
    last_id: null,
    use_last: false,
    reference_ids: [alternate.id],
  })
  set({ operation: 'edit', ...selectRoute(alt, get(), 'edit') })
  expect(send()).toMatchObject({
    mode: 'whole',
    marks: [],
    feather: 0,
    model_id: alt.id,
  })
  const frame = submission(get(), source, rev, models, 'zh', 'frame')
  expect(frame).toMatchObject({
    start: 3,
    end: 4,
    frame: 3,
    variants: [{ prompt: '' }],
    reference_ids: [],
    model_id: null,
  })
})
it('independent ink undo and frame windows survive a mode change without moving the cut', () => {
  const store = createShoot(source, 32, models)
  const get = store.getState,
    set = store.setState
  set({ editMode: 'markup' })
  get().ink([
    { kind: 'pin', points: [{ x: 3000, y: 6000 }], note: 'foo', width: 200 },
  ])
  get().undoInk()
  expect(get().markup.marks).toHaveLength(0)
  set({ editMode: 'mask' })
  get().undoInk(true)
  expect(get().mask.marks).toHaveLength(0)
  set({ editMode: 'markup' })
  get().undoInk(true)
  expect(get().markup.marks).toHaveLength(1)
  get().edge('start', 4)
  get().edge('end', 24)
  expect(get().range).toEqual({ start: 4, end: 24, frame: 23 })
  expect(get().keys.map((k) => k.at)).toEqual([4, 23])
  expect(money('CNY', 1767780)).toBe('¥1.76778')
  expect(money('USD', 10000)).toBe('$0.01')
  expect(money('CNY', null)).toBeNull()
})
it('keeps unverified providers out of the default and does not silently route to another model', () => {
  const get = createShoot(source, 0, []).getState
  expect(get().operation).toBe('camera')
  const stale = {
    ...get(),
    operation: 'edit' as const,
    modelIds: { edit: image.id },
  }
  const dir = submission(stale, source, rev, [alt], 'en')
  expect(issue(dir, stale, source, [alt])).toBe('route_unavailable')
})

it('retimes a project camera without losing the first or last framing on a short shot', () => {
  const keys = [100, 101, 104, 198, 199].map((at, i) => ({
    at,
    x: 50 + i * 100,
    y: 100 + i * 120,
    zoom: 100 + i * 6,
  }))
  const preset = resizeKeys(keys, { start: 0, end: 10001, frame: 0 })
  expect(resizeKeys(preset, { start: 100, end: 200, frame: 100 })).toEqual(keys)
  for (const n of [2, 3, 4, 5, 6, 12, 60]) {
    const path = resizeKeys(preset, { start: 3, end: 3 + n, frame: 3 })
    expect(path[0]).toEqual({ ...keys[0], at: 3 })
    expect(path.at(-1)).toEqual({ ...keys.at(-1), at: 2 + n })
    expect(new Set(path.map((k) => k.at)).size).toBe(Math.min(n, keys.length))
  }
})
