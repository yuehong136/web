import { z } from 'zod'
import { studioId as id } from '@/api/creative-script'

const uint = z.number().int().nonnegative()
const count = uint.positive()
const frame = uint.max(287)
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const image = count.max(12)
const stamp = z.object({
  target_id: id,
  shoot_id: id,
  variant: uint.max(3),
  asset_id: id,
  digest,
  proxy_digest: digest,
})
const anomaly = z.strictObject({
  kind: z.enum(['black', 'white', 'flat', 'freeze', 'flash', 'jump', 'length']),
  at: frame,
  end: count.max(288),
})
export const checked = stamp
  .extend({
    status: z.literal('checked'),
    frames: count.max(288),
    expected: count.max(288),
    curve: z.array(uint.max(255)).min(1).max(36),
    flags: z.array(anomaly).max(7),
  })
  .refine(
    (r) =>
      r.curve.length === Math.min(r.frames, 36) &&
      r.flags.every((f) => f.at < f.end && f.end <= r.frames),
  )
export const retainedStamp = stamp.extend({
  batch_id: id,
  variant: z.literal(0),
})
export const inspection = z.union([
  checked,
  stamp.extend({ status: z.literal('unavailable') }),
])
export type Checked = z.infer<typeof checked>
export type FrameStamp = z.infer<typeof stamp>
export function positions(frames: number) {
  return Array.from(new Set([0, Math.floor((frames - 1) / 2), frames - 1]))
}
export const citedImage = z.strictObject({ image, frame })
const grade = z.enum(['clear', 'watch', 'defect', 'unknown'])
const finding = stamp.extend({
  subject: grade,
  framing: grade,
  continuity: grade,
  verdict: grade,
  observation: z.string().min(1).max(420),
  recommendation: z.string().min(1).max(360),
  samples: z
    .array(citedImage.extend({ sha256: digest }))
    .min(2)
    .max(4),
  evidence: z.array(image).min(1).max(6),
})
export const findings = z
  .array(finding)
  .min(1)
  .max(3)
  .refine((entries) => {
    const samples = entries.flatMap((f) => f.samples)
    return (
      samples.every((s, i) => s.image === i + 1) &&
      new Set(entries.map((f) => f.shoot_id)).size === entries.length &&
      entries.every((f) => {
        const candidates = f.samples.slice(1)
        const points = positions(candidates[candidates.length - 1].frame + 1)
        const grades = [f.subject, f.framing, f.continuity]
        const verdict = (['defect', 'watch', 'unknown', 'clear'] as const).find(
          (g) => grades.includes(g),
        )
        return (
          f.verdict === verdict &&
          f.variant === 0 &&
          candidates.length === points.length &&
          candidates.every((s, i) => s.frame === points[i]) &&
          new Set(f.evidence).size === f.evidence.length &&
          f.evidence.every((n) => n <= samples.length) &&
          candidates.some((s) => f.evidence.includes(s.image))
        )
      })
    )
  })
export type Finding = z.infer<typeof finding>

export const arc = z.strictObject({
  pace: z.enum(['rise', 'steady', 'release']),
  samples: z.array(id).max(8),
  auto_trial: z.boolean(),
})
export const transitions = z
  .array(
    z.object({
      scene: count.max(18),
      entry: z.string().min(1).max(300),
      exit: z.string().min(1).max(300),
      match: z.string().min(1).max(300),
    }),
  )
  .max(18)
  .refine((links) =>
    links.every((link, i) => !i || link.scene > links[i - 1].scene),
  )
export const sequence = z.strictObject({
  pace: z.enum(['rise', 'steady', 'release', 'check']),
  groups: z
    .array(
      z.strictObject({
        scene: count.max(18),
        gap: uint.max(2048),
        slots: z.array(count.max(48)).min(1).max(48),
        editable: z.boolean(),
      }),
    )
    .min(1)
    .max(18),
})
