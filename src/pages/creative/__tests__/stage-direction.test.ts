// @vitest-environment node
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import type { Receipt } from '@/api/creative-jobs'
import { motionSchema, type PerformanceTake } from '@/api/creative-performance'
import {
  contactProof,
  type StageChoice,
  type StageOptions,
} from '@/api/creative-stage'
import { lanSequence } from '@/pages/creative/stage/lan-scene'
import {
  bounds,
  chosen,
  conflict,
  makePlan,
  possible,
  verifyDirection,
} from '@/pages/creative/stage/direction'
import { pin, overlay, at } from '@/pages/creative/stage/curves'
import { jointsAtCut, pickupReport } from '@/pages/creative/stage/junctions'
import { dollyPlan } from '@/pages/creative/stage/dolly'
import {
  arms,
  toMovement,
  spanForGrip,
  updateContact,
  studyShots,
} from '@/pages/creative/stage/motion-ops'
import { writePose } from '@/pages/creative/stage/pickup'

const shot = lanSequence()[1]
const span = { start: 24, end: 48 }
const metadata = {
  goal: '  Open left hand   ',
  language: 'en' as const,
  revision_id: 'a'.repeat(32),
  clip_id: 'b'.repeat(32),
  model_id: 'c'.repeat(32),
}
const asset = 'b'.repeat(64)
const choice = (name: string, id: string): StageChoice => ({
  name,
  description: name,
  rigs: [shot.rig],
  pin: {
    provider: 'assets',
    skill_id: id.repeat(32),
    space_id: 'f'.repeat(32),
    version_id: id.repeat(32),
    digest: id.repeat(64),
    version: '1.0.0',
  },
})
const focus = choice('arc', 'd')
const perform = choice('actor', 'e')
const skills = [focus, perform]
const config: StageOptions = {
  available: true,
  engine: '5.3.1',
  max_frames: 144,
  build: 'a'.repeat(64),
  choices: skills,
  cast: [{ asset, label: 'Actor', rig: shot.rig }],
}

it('binds sampled minimums to the current rig, actual aspect and exact selection', () => {
  const measured = {
    take: shot,
    asset,
    aspect: 16 / 9,
    risks: [],
    minimum: Array.from({ length: shot.frames }, (_, i) => 110 + i),
  }
  const gate = dollyPlan(shot, span, 'wide', asset, measured)
  expect(gate.guide?.minimum_cm).toEqual(measured.minimum.slice(24, 48))
  expect(
    dollyPlan({ ...shot }, span, 'wide', asset, measured).guide,
  ).toBeUndefined()
  expect(dollyPlan(shot, span, 'tall', asset, measured).guide).toBeUndefined()
  expect(
    dollyPlan(shot, span, 'wide', 'c'.repeat(64), measured).guide,
  ).toBeUndefined()
  const distance = bounds(shot, 'pgDolly', 'wristL', span)
  expect(distance).toEqual(['distance'])
  expect(
    makePlan(metadata, shot, span, distance, { skills, asset }, gate.guide)
      ?.motion?.dolly,
  ).toEqual(gate.guide)
  expect(
    makePlan(metadata, shot, span, ['lens'], { skills, asset }, gate.guide),
  ).toBeNull()
  expect(
    makePlan(metadata, shot, null, distance, { skills, asset }, gate.guide),
  ).toBeNull()
  expect(
    makePlan(metadata, shot, span, distance, undefined, gate.guide),
  ).toBeNull()
  const locked = pin(shot, 'distance')
  expect(
    dollyPlan(locked, span, 'wide', asset, { ...measured, take: locked })
      .blocked,
  ).toBe('pgNoTracks')
})

it('offers handles only when they clear both matched ends without widening access', () => {
  const minimum: number[] = Array.from({ length: shot.frames }, (_, i) =>
    i >= 24 && i < 48 ? 600 : 80,
  )
  const report = { take: shot, asset, aspect: 1, risks: [], minimum }
  const result = dollyPlan(shot, span, 'square', asset, report)
  expect(result.blocked).toBe('framing_infeasible')
  expect(result.guide).toBeUndefined()
  expect(result.suggest).toEqual({ start: 11, end: 61 })
  expect(
    dollyPlan(shot, result.suggest!, 'square', asset, report).guide?.minimum_cm,
  ).toHaveLength(50)
  minimum[24] = 1100
  expect(dollyPlan(shot, span, 'square', asset, report)).toEqual({
    blocked: 'pgDollyFar',
  })
  expect(
    dollyPlan(shot, { start: 4, end: 6 }, 'square', asset, report).blocked,
  ).toBe('pgDollyRange')
})

it('pairs skinned sole samples with the measured support and rejects out-of-shot reports', () => {
  const foot = { samples: 7, max_mm: 0.02, worst: 11 }
  const mesh = {
    samples: 7,
    points: 26,
    height_mm: -0.003,
    height_frame: 10,
    slide_mm: 0.02,
    slide_frame: 13,
  }
  const report = {
    frames: 15,
    hits: [],
    anchors: { L: foot },
    soles: { L: mesh },
    prop_visible: false,
  }
  expect(contactProof.parse(report)).toEqual(report)
  expect(contactProof.safeParse({ ...report, hits: [3] }).success).toBe(false)
  expect(
    contactProof.safeParse({ ...report, anchors: { R: foot } }).success,
  ).toBe(false)
  for (const changes of [
    { samples: 8 },
    { points: 0 },
    { slide_frame: 15 },
    { height_frame: 18 },
    { height_mm: Infinity },
    { slide_mm: -2 },
  ]) {
    expect(
      contactProof.safeParse({
        ...report,
        soles: { L: { ...mesh, ...changes } },
      }).success,
    ).toBe(false)
  }
})

it('only accepts clearance receipts on a distance-only camera move of the measured duration', () => {
  const tracks = { distance: [{ frame: 30, value: 230, ease: 'smooth' }] }
  const fit = { frames: 24, under: 7, lift_cm: 9, peak_cm: 230 }
  const move = {
    scope: 'camera',
    base: asset,
    channels: ['distance'],
    window: span,
    patch: { window: span, scope: 'camera', note: 'Reframe', tracks, fit },
  }
  expect(motionSchema.safeParse(move).success).toBe(true)
  expect(
    motionSchema.safeParse({ ...move, channels: ['distance', 'pan'] }).success,
  ).toBe(false)
  expect(
    motionSchema.safeParse({
      ...move,
      patch: { ...move.patch, fit: { ...fit, frames: 25 } },
    }).success,
  ).toBe(false)
})

it('limits the director to prop keys, excluding locked height, hand and camera', () => {
  const selected = bounds(pin(shot, 'float'), 'pgPropOnly', 'distance', null)
  expect(selected).toEqual(['orb', 'orbX', 'orbZ'])
  const result = makePlan(metadata, shot, null, selected, { skills, asset })
  expect(result?.motion).toMatchObject({ scope: 'action', channels: selected })
})

it('sends only writable left-hand controls, omitting pinned channels and overlapping pickups', () => {
  const p = pin(shot, 'rollL')
  const hand = writePose(p, { start: 44, end: 49 }, { wristL: 9 }, 46)
  const selected = bounds(hand, 'pgLeft', 'bendR', span)
  expect(selected).toEqual(['gripL'])
  const body = makePlan(metadata, hand, span, selected, { skills, asset })
  expect(body).toEqual({
    ...metadata,
    goal: 'Open left hand',
    assets: [],
    confirm_one_call: true,
    asset,
    blender: focus.pin,
    alternatives: [perform.pin],
    motion: {
      scope: 'action',
      window: span,
      source: hand,
      channels: ['gripL'],
    },
  })
  expect(makePlan(metadata, hand, span, [])).toBeNull()
  expect(makePlan(metadata, hand, span, ['rollL'])).toBeNull()
  expect(
    makePlan(metadata, hand, span, ['gripL'], { skills: [], asset }),
  ).toBeNull()
  expect(makePlan(metadata, hand, span, ['wristL'])).toBeNull()
  expect(bounds(hand, 'pgOnly', 'distance', span)).toEqual(['distance'])
})

it('measures a local retake against its unrounded source and exposes any old unprotected join', () => {
  const edit = writePose(shot, span, { rollL: 67 }, 36)
  const result = pickupReport(shot, edit, span, ['rollL'])
  expect(result.cuts).toEqual([24, 47])
  expect(result.peak).toBe(36)
  expect(result.mismatches).toEqual([])
  expect(result.count).toBeGreaterThan(0)
  expect(result.count).toBeLessThanOrEqual(24)
  expect(
    pickupReport(shot, writePose(edit, span, { rollL: 33 }, 47), span, [
      'rollL',
    ]).mismatches,
  ).toEqual([47])
  expect(jointsAtCut({ start: 0, end: 120 }, 120)).toEqual([])
  expect(jointsAtCut({ start: 5, end: 7 }, 120)).toEqual([])
  expect(jointsAtCut({ start: 2, end: 120 }, 120)).toEqual([2])
})
function digest(t: PerformanceTake) {
  return createHash('sha256')
    .update(
      JSON.stringify(t, (_k, v: unknown) => {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return v
        return Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      }),
    )
    .digest('hex')
}
const patch = {
  scope: 'action' as const,
  note: 'open',
  window: span,
  tracks: { gripL: [{ frame: 36, value: 19, ease: 'smooth' as const }] },
}
const output = overlay(shot, patch)!
const job: Receipt = {
  id: '1'.repeat(32),
  state: 'complete',
  kind: 'plan',
  clip_id: metadata.clip_id,
  revision_id: metadata.revision_id,
  created_at: '2026-12-22',
  model: 'example',
  items: [],
  error: null,
  sha256: null,
  bytes: null,
  tokens: 100,
  cost_usd: null,
  price_source: null,
  motion: {
    scope: 'action',
    channels: ['gripL'],
    window: span,
    base: digest(shot),
    patch,
  },
  directive: {
    asset,
    build: config.build,
    engine: config.engine,
    skill: perform.name,
    digest: perform.pin.digest,
    version: perform.pin.version,
    considered: ['arc', 'actor'],
    protocol: '2026-07-28',
    tool: 'stage_performance',
    approval: digest(output),
    steps: [
      'build_character',
      'animate_scene',
      'render_frames',
      'export_scene',
    ],
    calls: ['inspect_scene', 'stage_performance'],
  },
}
it('honors the chosen P8 version, allowed names, engine build and rig content', () => {
  expect(possible(skills)).toEqual(skills)
  expect(possible(skills, [])).toEqual([])
  expect(possible(skills, [perform.pin.version_id])).toEqual([perform])
  expect(possible(skills, ['revoked'])).toEqual([])
  expect(possible([focus, { ...perform, name: focus.name }])).toEqual([])
  expect(chosen(job, config, shot.rig)).toEqual(perform)
  expect(conflict(job, config, shot.rig)).toBeNull()
  expect(conflict(job, { ...config, build: asset }, shot.rig)).toBe(
    'pgEngineChanged',
  )
  expect(conflict(job, { ...config, cast: [] }, shot.rig)).toBe(
    'performance_asset_changed',
  )
  expect(conflict(job, { ...config, choices: [focus] }, shot.rig)).toBe(
    'performance_skill_changed',
  )
  expect(chosen(job, { ...config, build: asset }, shot.rig)).toBeUndefined()
  expect(
    chosen(
      job,
      { ...config, cast: [{ ...config.cast[0], asset: 'd'.repeat(64) }] },
      shot.rig,
    ),
  ).toBeUndefined()
  expect(
    chosen(
      job,
      { ...config, choices: [focus, choice('actor', 'c')] },
      shot.rig,
    ),
  ).toBeUndefined()
})

it('validates both take hashes, placement, permitted lanes and version before preview', async () => {
  const read = (r: Receipt, t = shot, id = metadata.clip_id) =>
    verifyDirection(r, t, id, metadata.revision_id)
  expect(await read(job)).toEqual(output)
  for (let f = 0; f < shot.frames; f++) {
    expect(at(output, 'distance', f)).toBe(at(shot, 'distance', f))
    if (f < 24 || f >= 48)
      expect(at(output, 'gripL', f)).toBe(at(shot, 'gripL', f))
  }
  expect(await read({ ...job, revision_id: 'stale' })).toBeNull()
  expect(await read(job, shot, 'other')).toBeNull()
  expect(await read(job, pin(shot, 'wristR'))).toBeNull()
  expect(
    await read({ ...job, motion: { ...job.motion!, channels: ['wristL'] } }),
  ).toBeNull()
  expect(
    await read({
      ...job,
      directive: { ...job.directive!, approval: digest(shot) },
    }),
  ).toBeNull()
})

it('authorizes the walking model separately and restricts a handoff to one arm in the seventh second', () => {
  const [a, b] = studyShots()
  const walk = bounds(a, 'pgWalkAI', 'lens', null)
  expect(walk).not.toContain('lens')
  expect(bounds(a, 'pgWalkAI', 'lens', span)).toEqual([])
  expect(bounds(pin(a, 'heelL'), 'pgWalkAI', 'lens', null)).toEqual([])
  expect(
    makePlan(metadata, a, null, walk, undefined, undefined, 'locomotion'),
  ).toBeNull()
  expect(
    makePlan(
      metadata,
      a,
      null,
      walk,
      { skills, asset },
      undefined,
      'locomotion',
    )?.motion?.intent,
  ).toBe('locomotion')
  const g = {
    x: 370,
    y: 1230,
    z: 408,
    side: 'L' as const,
    start: 24,
    touch: 32,
    lift: 37,
    end: 47,
  }
  const bare = { ...b, contacts: { version: 'contacts/1' as const, grasp: g } }
  expect(bounds(bare, 'pgRetime', 'lens', span)).toEqual([])
  expect(toMovement(bare, 'Contact only', '5'.repeat(32))?.contacts).toEqual(
    bare.contacts,
  )
  const t = {
    ...bare,
    tracks: {
      ...b.tracks,
      liftL: [{ frame: 8, value: 8, ease: 'linear' as const }],
    },
  }
  expect(spanForGrip(t, 120)).toEqual(span)
  expect(bounds(t, 'pgRetime', 'lens', span).sort()).toEqual(arms('L').sort())
  expect(bounds(t, 'pgRetime', 'lens', null)).toEqual([])
  expect(bounds(pin(t, 'liftL'), 'pgRetime', 'lens', span)).toEqual([])
  expect(
    makePlan(
      metadata,
      t,
      span,
      arms('L'),
      { skills, asset },
      undefined,
      'retime',
    )?.motion?.window,
  ).toEqual(span)
  expect(
    makePlan(
      metadata,
      t,
      span,
      [...arms('L'), 'turn'],
      { skills, asset },
      undefined,
      'retime',
    ),
  ).toBeNull()
  expect(updateContact(t, { grasp: { ...g, touch: 47 } })).toBe(t)
  const pinned = pin(t, 'orbZ')
  expect(updateContact(pinned, { grasp: undefined })).toBe(pinned)
  expect(updateContact(t, { grasp: undefined })).not.toHaveProperty('contacts')
  const id = '7'.repeat(32)
  expect(toMovement(b, 'Camera only', id)).toBeUndefined()
  const bank = toMovement(
    {
      ...t,
      tracks: { ...t.tracks, liftL: [{ frame: 0, value: 33, ease: 'smooth' }] },
    },
    'Gesture',
    id,
  )
  expect(Object.keys(bank!.tracks)).toEqual(['liftL'])
  expect(bank?.contacts?.grasp).toEqual(g)
})

it('reads action pins while pending, requires the approved contact time and never mixes local retakes', () => {
  const cue = { action: 'collect' as const, touch: 32 }
  const source = studyShots()[1]
  const channels = bounds(source, 'pgSequence', 'liftL', null)
  const request = makePlan(
    metadata,
    source,
    null,
    channels,
    { asset, skills },
    undefined,
    'sequence',
    cue,
  )
  expect(request?.motion?.cue).toEqual(cue)
  const waiting = {
    scope: 'action',
    intent: 'sequence',
    cue,
    base: asset,
    patch: null,
    channels,
  }
  expect(motionSchema.safeParse(waiting).success).toBe(true)
  const grasp = {
    start: 24,
    end: 47,
    touch: 32,
    lift: 37,
    x: 370,
    y: 1230,
    z: 408,
    side: 'L',
  }
  const patch = {
    tracks: { bendL: [{ frame: 20, value: 10, ease: 'smooth' }] },
    scope: 'action',
    note: 'Hold',
    contacts: { version: 'contacts/1', grasp },
  }
  expect(motionSchema.safeParse({ ...waiting, patch }).success).toBe(true)
  expect(
    motionSchema.safeParse({ ...waiting, patch, cue: { ...cue, touch: 33 } })
      .success,
  ).toBe(false)
  expect(
    motionSchema.safeParse({ ...waiting, intent: 'locomotion' }).success,
  ).toBe(false)
  expect(
    motionSchema.safeParse({ ...waiting, intent: 'retime', window: span })
      .success,
  ).toBe(false)
})
