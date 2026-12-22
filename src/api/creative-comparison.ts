import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { APIError, apiClient } from '@/api/client'
import {
  projectPath,
  studioConfig,
  studioPart,
  studioValue,
} from '@/api/creative'
import { assetSchema, studioId as id } from '@/api/creative-document'
import { checked, findings, positions } from '@/api/creative-evidence'
import type { MissionDetail } from '@/api/creative-missions'

const ids = z
  .array(id)
  .max(3)
  .refine((v) => new Set(v).size === v.length)
const proof = z.string().regex(/^[0-9a-f]{64}$/)
const schema = z.strictObject({
  mission_id: id,
  branch_id: id,
  revision_id: id,
  origin_id: id,
  report_id: id,
  rule: z.literal('framing/1'),
  automatic: z.boolean(),
  proof,
  findings,
  before: z.array(checked).min(1).max(3),
  after: z.array(checked).min(1).max(3),
  assets: z.array(assetSchema).min(1).max(3),
  retainable: ids,
  exceptions: ids,
})
export type Comparison = z.infer<typeof schema>
export const selection = z.strictObject({ comparison: proof, keep: ids })
export type Selection = z.infer<typeof selection>
function verify(ok: boolean): asserts ok {
  if (!ok)
    throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'evidence_changed')
}

export async function compareTakes(
  pid: string,
  branch: string,
  detail: MissionDetail,
  signal?: AbortSignal,
): Promise<Comparison> {
  const { mission: m } = detail
  verify(m.kind === 'batch' && !!m.scope.inspect_id && !!m.parent_id)
  const r = studioValue(
    schema,
    await apiClient.get<unknown>(
      projectPath(pid) +
        '/missions/' +
        studioPart(m.id) +
        '/comparison?branch_id=' +
        studioPart(branch),
      { ...studioConfig, signal },
    ),
  )
  const steps = m.steps.filter((s) => !['pending', 'skipped'].includes(s.state))
  const targets = r.before.map((b) => b.target_id)
  verify(
    r.mission_id === m.id &&
      r.branch_id === branch &&
      r.revision_id === m.revision_id &&
      r.report_id === m.parent_id &&
      r.origin_id === m.scope.inspect_id &&
      r.findings.length === r.before.length &&
      r.assets.length === r.before.length &&
      new Set(targets).size === targets.length &&
      isEqual([...targets].sort(), [...m.scope.targets].sort()) &&
      r.exceptions.concat(r.retainable).every((id) => targets.includes(id)) &&
      r.after.length === steps.length,
  )
  for (const [i, b] of r.before.entries()) {
    const f = r.findings[i]
    const a = r.assets[i]
    verify(
      b.target_id === f.target_id &&
        b.shoot_id === f.shoot_id &&
        b.asset_id === f.asset_id &&
        b.variant === f.variant &&
        b.digest === f.digest &&
        b.proxy_digest === f.proxy_digest &&
        a.id === b.asset_id &&
        a.digest === b.digest &&
        a.origin.kind === 'shoot' &&
        a.origin.source_id === b.shoot_id &&
        a.variants.includes('proxy') &&
        isEqual(
          positions(b.frames),
          f.samples.slice(1).map((s) => s.frame),
        ),
    )
    if (r.retainable.includes(b.target_id))
      verify(
        !b.flags.length &&
          b.frames === b.expected &&
          f.verdict === 'clear' &&
          f.evidence.includes(f.samples[0].image) &&
          r.findings.some(
            (peer) =>
              peer !== f &&
              peer.samples.slice(1).some((s) => f.evidence.includes(s.image)),
          ),
      )
  }
  for (const [i, after] of r.after.entries()) {
    const s = steps[i]
    const take = detail.shoots.find((t) => t.id === s.shoot_id)
    const old = r.findings.find((f) => f.target_id === s.target_id)
    verify(
      !!take &&
        !!old &&
        take.scope.action === 'camera' &&
        take.items.length === 1 &&
        take.items[0].asset_id === after.asset_id &&
        isEqual(take.items[0].inspection, after) &&
        detail.assets.some(
          (a) => a.id === after.asset_id && a.digest === after.digest,
        ) &&
        s.target_id === after.target_id &&
        s.shoot_id === after.shoot_id &&
        after.variant === 0 &&
        after.shoot_id !== old.shoot_id &&
        !r.retainable.includes(s.target_id) &&
        old.samples.slice(1).some((p) => p.image === old.evidence[0]),
    )
    if (r.automatic)
      verify(
        !!m.scope.reframe?.includes(s.target_id) &&
          !r.exceptions.includes(s.target_id) &&
          old.framing === 'defect' &&
          old.subject === 'clear' &&
          old.evidence.includes(old.samples[0].image) &&
          (r.findings.length === 1 ||
            (old.continuity === 'clear' &&
              r.findings.some(
                (peer) =>
                  peer !== old &&
                  peer.samples
                    .slice(1)
                    .some((p) => old.evidence.includes(p.image)),
              ))),
      )
  }
  return r
}
