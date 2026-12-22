import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { apiClient, APIError } from '@/api/client'
import {
  editHeaders,
  projectPath,
  studioBlob,
  studioConfig,
  studioPart,
  studioValue,
} from '@/api/creative'
import { cameraFrameMap } from '@/api/creative-offsets'
import { matchesChecksum } from '@/api/creative-checksum'
import { studioId as id, type Asset, type Clip } from '@/api/creative-document'
import {
  cameraPoint,
  cameraRecipe,
  invocation,
  skillPackage,
  skillControls,
  type SkillCard,
  type SkillRequest,
} from '@/api/creative-recipes'

const count = z.number().int().nonnegative()
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const placement = z.strictObject({ revision_id: id, target_id: id })
const capture = placement.extend({
  shoot_id: id,
  asset_id: id,
  asset_digest: digest,
  offset: count.max(287),
  used: count.positive().max(288),
  frames: count.min(2).max(288),
  camera: cameraRecipe,
  plate: z.strictObject({
    asset_id: id,
    digest,
    in_frame: count.max(43200),
    crop: count.max(1000),
    fit: z.enum(['contain', 'cover']),
    format: z.enum(['wide', 'tall', 'square']),
  }),
  controls: skillControls.nullable(),
  dispatches: z.literal(0),
})
const trial = placement.extend({
  start: count.max(43200),
  end: count.positive().max(43200),
  frame: count.max(43200),
  crop: count.max(1000).optional(),
  language: z.enum(['en', 'zh']),
  model_id: z.null(),
  skill: invocation.extend({ source: id }),
})
const version = z.strictObject({ id, number: count.positive(), digest })
const result = version.extend({
  keys: z.array(cameraPoint.extend({ at: count.max(43200) })).max(8),
  captions: z.array(z.string().min(1).max(560)).max(4),
})
const outcomes = z
  .strictObject({
    approved: count.positive(),
    completed: count,
    adjusted: count,
    on_cut: count.nullable(),
  })
  .refine(
    (v) =>
      v.approved >= Math.max(v.completed, v.adjusted) &&
      (v.on_cut ?? 0) <= v.completed,
  )
const comparison = placement.extend({
  crop: count.max(1000),
  start: count,
  end: count.positive(),
  dispatches: z.literal(0),
  format: z.enum(['wide', 'tall', 'square']),
  current: result,
  previous: z
    .union([result, version.extend({ problem: z.string().min(1).max(80) })])
    .nullable(),
  outcomes: z.record(id, outcomes),
})
const guide = z.strictObject({
  edition_id: id,
  number: count.positive(),
  digest,
  name: z.string().regex(/^cairvo-(?:camera|title)-[a-f0-9]{16}$/),
  instructions: z.string().min(1).max(8192),
  reference: z.string().min(1).max(8192),
  frame_map: z.string().max(16384).nullable(),
  host_policy: z.literal('policy:\n  allow_implicit_invocation: false\n'),
  bytes: count.positive().max(65536),
  sha256: digest,
})

export type CapturedMove = z.infer<typeof capture>
export type SkillComparison = z.infer<typeof comparison>
export type SkillGuide = z.infer<typeof guide>
export type GuideLanguage = 'en' | 'zh' | 'ko'

function verify(condition: unknown): asserts condition {
  if (!condition)
    throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'skill_changed')
}

function portable(card: SkillCard) {
  verify(
    card.mine &&
      !card.binding &&
      card.visibility !== 'retired' &&
      !('guide' in card.package.recipe),
  )
}

// Native identities use compact, sorted UTF-8 JSON. Recipe keys are ASCII and numbers are integers.
async function checkDigest(card: SkillCard, expected: string) {
  const serialized = JSON.stringify(card.package, (_key, v: unknown) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v
    return Object.fromEntries(
      Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    )
  })
  verify(await matchesChecksum(new Blob([serialized]), expected))
}

function path(card: SkillCard) {
  portable(card)
  return (
    '/v1/creative/skills/' +
    studioPart(card.series_id) +
    '/editions/' +
    studioPart(card.id) +
    '/kit'
  )
}

async function checkedGuide(card: SkillCard, metadata: unknown) {
  const meta = studioValue(guide, metadata)
  verify(
    meta.edition_id === card.id &&
      meta.number === card.number &&
      meta.name.startsWith(
        'cairvo-' + card.package.recipe.tool.split('/')[0] + '-',
      ),
  )
  let value: unknown
  try {
    value = JSON.parse(meta.reference)
  } catch {
    verify(false)
  }
  verify(isEqual(studioValue(skillPackage, value), card.package))
  const recipe = card.package.recipe
  verify(
    meta.frame_map ===
      (recipe.tool === 'camera/1' ? cameraFrameMap(recipe) : null),
  )
  await checkDigest(card, meta.digest)
  return meta
}

export const experience = {
  async capture(
    pid: string,
    revision: string,
    clip: Clip,
    asset: Asset,
    signal?: AbortSignal,
  ) {
    const body = studioValue(placement, {
      revision_id: revision,
      target_id: clip.id,
    })
    const data = studioValue(
      capture,
      await apiClient.post<unknown>(
        projectPath(pid) + '/skills/capture',
        body,
        {
          ...editHeaders(revision),
          signal,
        },
      ),
    )
    verify(
      data.revision_id === revision &&
        data.target_id === clip.id &&
        asset.kind === 'video' &&
        asset.origin.kind === 'shoot' &&
        asset.origin.action === 'camera' &&
        asset.origin.index === 0 &&
        asset.origin.raw === false &&
        asset.origin.source_id === data.shoot_id &&
        data.asset_id === asset.id &&
        data.asset_digest === asset.digest &&
        data.frames === asset.properties.frames &&
        data.offset === clip.in_frame &&
        data.used === clip.frames &&
        data.offset + data.used <= data.frames &&
        data.plate.asset_id !== asset.id,
    )
    return data
  },
  async compare(
    pid: string,
    card: SkillCard,
    request: SkillRequest,
    signal?: AbortSignal,
  ) {
    portable(card)
    const body = studioValue(trial, request)
    verify(
      body.skill.source === card.id &&
        body.start <= body.frame &&
        body.frame < body.end,
    )
    const data = studioValue(
      comparison,
      await apiClient.post<unknown>(
        projectPath(pid) + '/skills/compare',
        body,
        {
          ...editHeaders(body.revision_id),
          signal,
        },
      ),
    )
    const { current, previous } = data
    verify(
      data.revision_id === body.revision_id &&
        data.target_id === body.target_id &&
        data.start === body.start &&
        data.end === body.end &&
        data.crop === (body.crop ?? 500) &&
        current.id === card.id &&
        current.number === card.number &&
        (!previous ||
          (previous.number + 1 === current.number &&
            previous.id !== current.id)),
    )
    const camera = card.package.recipe.tool === 'camera/1'
    for (const item of [current, previous]) {
      if (!item || 'problem' in item) continue
      if (camera) {
        const keys = item.keys
        verify(
          !item.captions.length &&
            keys.length >= 2 &&
            keys[0].at === data.start &&
            keys.at(-1)?.at === data.end - 1 &&
            keys.every((k, i) => i === 0 || k.at > keys[i - 1].at),
        )
      } else verify(item.captions.length && !item.keys.length)
    }
    for (const [key, o] of Object.entries(data.outcomes))
      verify(
        (key === current.id || key === previous?.id) &&
          (o.on_cut !== null) === camera,
      )
    await checkDigest(card, current.digest)
    return data
  },
  async guide(card: SkillCard, language: GuideLanguage, signal?: AbortSignal) {
    const raw = await apiClient.get<unknown>(
      path(card) + '?language=' + encodeURIComponent(language),
      { ...studioConfig, signal },
    )
    return checkedGuide(card, raw)
  },
  async download(
    card: SkillCard,
    language: GuideLanguage,
    preview: SkillGuide,
    signal?: AbortSignal,
  ) {
    const url = path(card)
    const meta = await checkedGuide(card, preview)
    const blob = await studioBlob(
      url +
        '.zip?language=' +
        encodeURIComponent(language) +
        '&expected=' +
        meta.sha256,
      ['application/zip'],
      meta.bytes,
      signal,
    )
    verify(
      blob.size === meta.bytes && (await matchesChecksum(blob, meta.sha256)),
    )
    return blob
  },
}
