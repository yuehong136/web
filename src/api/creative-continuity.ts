import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { APIError, apiClient } from '@/api/client'
import {
  editHeaders,
  projectPath,
  studioBlob,
  studioConfig,
  studioPart,
  studioValue,
} from '@/api/creative'
import { studioId as id, type Cut } from '@/api/creative-document'
import { checked, type FrameStamp } from '@/api/creative-evidence'
import { assembly } from '@/api/creative-missions'

const time = z.number().int().min(0).max(43200)
const index = time.max(2047)
const group = z.object({
  id,
  scripted: z.boolean(),
  index,
  stop: time.max(2048),
  start: time,
  end: time,
})
const use = z.object({
  index,
  scene: index,
  status: z.enum(['current', 'stale', 'exception']),
  change: z.boolean(),
  gap: index,
  version: id,
})
const thread = z.object({ role_id: id, uses: z.array(use).max(2048) })
export const continuityIndex = z
  .object({
    revision_id: id,
    groups: z.array(group).max(2048),
    blocks: z
      .array(z.enum(['locked', 'slate', 'duration', 'full']).nullable())
      .max(2048),
    threads: z.array(thread).max(256),
  })
  .refine(({ groups, blocks, threads }) => {
    let next = 0,
      end = 0
    for (const g of groups) {
      if (g.index !== next || g.start !== end || g.stop <= next || g.end <= end)
        return false
      next = g.stop
      end = g.end
    }
    return (
      next === blocks.length &&
      new Set(threads.map((t) => t.role_id)).size === threads.length &&
      threads.every((t) =>
        t.uses.every((u, i) => {
          const g = groups[u.scene]
          const last = t.uses[i - 1]
          return (
            !!g &&
            u.index >= g.index &&
            u.index < g.stop &&
            (!last || u.index > last.index) &&
            u.change === !!(last && last.version !== u.version) &&
            u.gap === (last ? Math.max(0, u.scene - last.scene - 1) : 0)
          )
        }),
      )
    )
  })
export type ContinuityIndex = z.infer<typeof continuityIndex>
export type Appearance = z.infer<typeof use>
export type SceneRange = z.infer<typeof group>
const correction = z
  .strictObject({
    revision_id: id,
    role_id: id,
    version_id: id,
    targets: z.array(id).min(1).max(2048),
    action: z.enum(['align', 'exception', 'attach']),
    reason: z
      .string()
      .max(160)
      .refine((s) =>
        [...s].every((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127),
      ),
  })
  .refine(
    (c) =>
      new Set(c.targets).size === c.targets.length &&
      (c.action === 'exception') === !!c.reason.trim(),
  )
export type Correction = z.infer<typeof correction>
const variant = time.max(3)
const shotPath = (pid: string, sid: string, i: number) =>
  `${projectPath(pid)}/shoots/${studioPart(sid)}/variants/${studioValue(variant, i)}`
function verify(ok: boolean): asserts ok {
  if (!ok)
    throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'evidence_changed')
}

export const continuity = {
  async index(
    pid: string,
    revision: string,
    document: Cut,
    signal?: AbortSignal,
  ) {
    const map = studioValue(
      continuityIndex,
      await apiClient.get<unknown>(
        projectPath(pid) + '/continuity?revision_id=' + studioPart(revision),
        { ...editHeaders(revision), signal },
      ),
    )
    const roles = document.book?.roles ?? []
    verify(
      map.revision_id === revision &&
        map.blocks.length === document.clips.length &&
        map.threads.length === roles.length,
    )
    for (const g of map.groups) {
      const first = document.clips[g.index]
      verify(
        g.id === (g.scripted ? first.script?.scene_id : first.id) &&
          document.clips
            .slice(g.index, g.stop)
            .reduce((p, c) => p + c.frames, g.start) === g.end,
      )
    }
    let total = 0
    map.threads.forEach((t, i) => {
      const role = roles[i]
      verify(t.role_id === role.id)
      for (const u of t.uses) {
        const pin = document.clips[u.index].script?.pins.find(
          (p) => p.role_id === t.role_id,
        )
        verify(
          pin?.version_id === u.version &&
            u.status ===
              (pin.exception.trim()
                ? 'exception'
                : role.versions.at(-1)?.id === pin.version_id
                  ? 'current'
                  : 'stale'),
        )
        total++
      }
    })
    verify(
      total ===
        document.clips.reduce((n, c) => n + (c.script?.pins.length ?? 0), 0),
    )
    return map
  },
  async preview(pid: string, document: Cut, input: Correction) {
    const cmd = studioValue(correction, input)
    const result = studioValue(
      assembly,
      await apiClient.post<unknown>(
        projectPath(pid) + '/continuity/preview',
        cmd,
        editHeaders(cmd.revision_id),
      ),
    )
    const role = document.book?.roles.find((r) => r.id === cmd.role_id)
    const latest = role?.versions.at(-1)?.id
    const targets = new Set(cmd.targets)
    verify(
      !!latest &&
        result.base === cmd.revision_id &&
        result.impact.placements.every((p) => targets.has(p.id)),
    )
    // Exactly one pin per selected placement may change. No cut, audio or unrelated edit is permitted.
    const expected = structuredClone(document)
    for (const clip of expected.clips) {
      if (!targets.delete(clip.id)) continue
      verify(!clip.locked)
      clip.script ??= { scene_id: null, pins: [], lines: [] }
      const pin = clip.script.pins.find((p) => p.role_id === cmd.role_id)
      if (cmd.action === 'attach') {
        verify(!pin && cmd.version_id === latest)
        clip.script.pins.push({
          role_id: cmd.role_id,
          version_id: latest,
          exception: '',
        })
      } else {
        verify(
          pin?.version_id === cmd.version_id &&
            pin.version_id !== latest &&
            !pin.exception.trim(),
        )
        if (cmd.action === 'align') pin.version_id = latest
        else pin.exception = cmd.reason.trim()
      }
    }
    verify(!targets.size && isEqual(result.document, expected))
    return result
  },
  async check(
    pid: string,
    sid: string,
    i: number,
    aid: string,
    target: string,
  ) {
    const result = studioValue(
      checked,
      await apiClient.post<unknown>(
        shotPath(pid, sid, i) + '/check',
        {},
        { ...studioConfig, timeout: 120000 },
      ),
    )
    verify(
      result.shoot_id === sid &&
        result.variant === i &&
        result.asset_id === aid &&
        result.target_id === target,
    )
    return result
  },
  async citation(
    pid: string,
    mid: string,
    sample: { image: number; sha256: string },
    signal?: AbortSignal,
  ) {
    const proof = studioValue(z.string().regex(/^[a-f0-9]{64}$/), sample.sha256)
    const ordinal = studioValue(time.positive().max(12), sample.image)
    const blob = await studioBlob(
      projectPath(pid) +
        '/missions/' +
        studioPart(mid) +
        '/samples/' +
        ordinal +
        '?proof=' +
        proof,
      ['image/jpeg'],
      512 * 1024,
      signal,
    )
    const bytes = await crypto.subtle.digest(
      'SHA-256',
      await blob.arrayBuffer(),
    )
    verify(
      Array.from(new Uint8Array(bytes), (v) =>
        v.toString(16).padStart(2, '0'),
      ).join('') === proof,
    )
    return blob
  },
  frame(pid: string, r: FrameStamp, at: number, signal?: AbortSignal) {
    const proof = studioValue(
      z.string().regex(/^[a-f0-9]{64}$/),
      r.proxy_digest,
    )
    return studioBlob(
      shotPath(pid, r.shoot_id, r.variant) +
        `/frame?at=${studioValue(time.max(287), at)}&proof=${proof}`,
      ['image/jpeg'],
      512 * 1024,
      signal,
    )
  },
}
