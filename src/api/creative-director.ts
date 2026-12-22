import { z } from 'zod'
import { studioId } from '@/api/creative-document'
import { matchesMethods } from '@/api/skill-use-contract'
import isEqual from 'lodash/isEqual'
import type { Cut } from '@/api/creative-document'
import { selection, type Selection } from '@/api/creative-comparison'
import { positions } from '@/api/creative-evidence'
import { APIError, apiClient } from '@/api/client'
import {
  editHeaders,
  projectPath,
  studioConfig,
  studioPart,
  studioValue,
} from '@/api/creative'
import {
  assembly,
  batchOffer,
  directorModels,
  missionDetail,
  permission,
  picks,
  planOffer,
  projectBrief,
  projectDraft,
  projectHistory,
  projectMission,
  type Decision,
  type Mission,
  type Permission,
  type PickList,
  type ProjectBrief,
} from '@/api/creative-missions'

const path = (pid: string) => projectPath(pid) + '/missions'
const item = (pid: string, id: string) => path(pid) + '/' + studioPart(id)
function verify(ok: boolean): asserts ok {
  if (!ok) throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'plan_changed')
}
const modelMatches = (model: { id: string } | null, key: string | null) =>
  (model?.id ?? null) === key
export type Command =
  | { action: 'resume'; epoch: number; consent: Permission }
  | { action: 'pause' | 'stop'; epoch: number }

export const director = {
  async models(signal?: AbortSignal) {
    return studioValue(
      directorModels,
      await apiClient.get<unknown>('/v1/creative/director-models', {
        ...studioConfig,
        signal,
      }),
    ).items
  },
  async history(
    pid: string,
    bid: string,
    before: string | null,
    signal?: AbortSignal,
  ) {
    return studioValue(
      projectHistory,
      await apiClient.get<unknown>(
        path(pid) +
          '?branch_id=' +
          studioPart(bid) +
          (before ? '&before=' + studioPart(before) : ''),
        { ...studioConfig, signal },
      ),
    )
  },
  async receipt(
    pid: string,
    bid: string,
    requestId: string,
    signal?: AbortSignal,
  ) {
    const payload = {
      branch_id: studioId.parse(bid),
      request_id: studioId.parse(requestId),
    }
    return studioValue(
      z.strictObject({ mission_id: studioId.nullable() }),
      await apiClient.post<unknown>(path(pid) + '/receipt', payload, {
        ...studioConfig,
        signal,
      }),
    ).mission_id
  },
  async detail(pid: string, id: string, signal?: AbortSignal, bid?: string) {
    const value = studioValue(
      missionDetail,
      await apiClient.get<unknown>(
        item(pid, id) + (bid ? '?branch_id=' + studioPart(bid) : ''),
        { ...studioConfig, signal },
      ),
    )
    verify(value.mission.id === id)
    return value
  },
  async quote(pid: string, input: ProjectBrief, document?: Cut) {
    const brief = studioValue(projectBrief, input)
    const result = studioValue(
      planOffer,
      await apiClient.post<unknown>(path(pid) + '/quote', brief, {
        ...editHeaders(brief.scope.revision_id),
        timeout: 120000,
      }),
    )
    const { scope: s } = brief
    const { slots } = result.context
    verify(matchesMethods(s.methods?.uses, result.context.methods))
    verify(
      isEqual(s.reframe, result.reframe) &&
        !!s.reframe === !!result.repair_rule,
    )
    verify(
      modelMatches(result.model, brief.model_id) &&
        result.context.language === s.language &&
        slots.length === s.targets.length + s.references.length &&
        slots.filter((slot) => slot.editable).length === s.targets.length,
    )
    const sequence = result.context.sequence
    verify(!!sequence === !!(s.arc || s.inspect_id))
    const included = new Set([...s.targets, ...s.references])
    const order = document?.clips.filter((c) => included.has(c.id)) ?? []
    if (sequence) {
      const { groups } = sequence
      verify(
        sequence.pace === (s.arc?.pace ?? 'check') &&
          order.length === slots.length &&
          slots.every(
            (slot, i) =>
              slot.kind === 'clip' &&
              slot.frames === order[i].frames &&
              slot.editable === s.targets.includes(order[i].id),
          ) &&
          isEqual(
            groups.flatMap((g) => g.slots),
            slots.map((c) => c.slot),
          ) &&
          groups.every(
            (g, i) =>
              g.scene === i + 1 &&
              g.editable === g.slots.some((n) => slots[n - 1]?.editable),
          ),
      )
    }
    const frames = slots.filter(
      (c, i) =>
        c.kind === 'clip' &&
        s.fields.includes('frames') &&
        (!s.arc || s.arc.samples.includes(order[i].id)),
    )
    let cursor = 0
    for (const c of slots) {
      verify(!!c.evidence === !!s.inspect_id)
      if (!frames.includes(c)) continue
      verify(
        c.image === ++cursor &&
          !!c.frames &&
          c.sampled_frame === Math.floor((c.frames - 1) / 2),
      )
      if (c.evidence) {
        const points = positions(c.evidence[c.evidence.length - 1].frame + 1)
        verify(
          points.length === c.evidence.length &&
            c.evidence.every(
              (e, i) => e.image === ++cursor && e.frame === points[i],
            ),
        )
      }
    }
    verify(
      cursor === result.stills.length &&
        (!s.fields.includes('frames') || frames.length > 0) &&
        (!!s.inspect_id || cursor <= 8),
    )
    verify(
      slots.every(
        (slot, i) =>
          slot.slot === i + 1 &&
          (s.fields.includes('notes') ||
            [
              slot.note,
              slot.group,
              slot.episode,
              slot.scene,
              slot.scene_note,
            ].every((v) => v === undefined)) &&
          (s.fields.includes('lines') || !slot.lines) &&
          (s.fields.includes('looks') || !slot.continuity) &&
          (s.previous_id || !slot.previous) &&
          (frames.includes(slot) ||
            (slot.image === undefined && slot.sampled_frame === undefined)),
      ),
    )
    return result
  },
  async plan(
    pid: string,
    input: ProjectBrief,
    expires: number,
    auth: Permission,
    key: string,
  ) {
    const brief = studioValue(projectBrief, input)
    const result = studioValue(
      projectMission,
      await apiClient.post<unknown>(
        path(pid),
        { brief, expires, consent: studioValue(permission, auth) },
        { ...editHeaders(brief.scope.revision_id, key), timeout: 120000 },
      ),
    )
    verify(
      result.kind === 'plan' &&
        modelMatches(result.model, brief.model_id) &&
        isEqual(result.scope, brief.scope),
    )
    return result
  },
  async preflight(pid: string, plan: Mission, steps: Decision[], key: string) {
    const input = studioValue(projectDraft, {
      steps,
      ...(plan.trial_id && plan.scope.arc ? { reuse_from: plan.trial_id } : {}),
    })
    const result = studioValue(
      batchOffer,
      await apiClient.post<unknown>(item(pid, plan.id) + '/preflight', input, {
        ...editHeaders(plan.revision_id, key),
        timeout: 180000,
      }),
    )
    const { entries } = result
    verify(entries.length === input.steps.length)
    for (const { direction: d, reused } of entries) {
      verify(!reused || reused.batch_id === plan.trial_id)
      const proposed = input.steps.find((b) => b.target_id === d.target_id)
      const selected =
        d.skill.source === 'relight'
          ? plan.scope.image_id
          : d.skill.source === 'animate'
            ? plan.scope.video_id
            : null
      verify(
        !!proposed &&
          plan.scope.targets.includes(d.target_id) &&
          d.revision_id === plan.revision_id &&
          d.model_id === selected &&
          d.start === 0 &&
          d.frame === 0 &&
          d.skill.source === proposed.source &&
          d.skill.value === proposed.value &&
          isEqual(d.skill.controls, proposed.controls),
      )
    }
    return result
  },
  async batch(
    pid: string,
    plan: Mission,
    steps: Decision[],
    shoots: string[],
    auth: Permission,
    key: string,
    expires?: number,
  ) {
    const body = {
      draft: studioValue(projectDraft, {
        steps,
        ...(plan.trial_id && plan.scope.arc
          ? { reuse_from: plan.trial_id }
          : {}),
      }),
      ...(plan.trial_id && plan.scope.arc ? { expires } : {}),
      shoots: shoots.map(studioPart),
      consent: studioValue(permission, auth),
    }
    const result = studioValue(
      projectMission,
      await apiClient.post<unknown>(item(pid, plan.id) + '/batches', body, {
        ...editHeaders(plan.revision_id, key),
        timeout: 120000,
      }),
    )
    verify(
      result.kind === 'batch' &&
        result.parent_id === plan.id &&
        result.draft?.reuse_from === body.draft.reuse_from &&
        result.revision_id === plan.revision_id &&
        isEqual(
          result.steps.map((s) => s.shoot_id),
          body.shoots,
        ),
    )
    return result
  },
  async control(pid: string, mission: Mission, body: Command, key: string) {
    const result = studioValue(
      projectMission,
      await apiClient.post<unknown>(
        item(pid, mission.id) + '/control',
        body,
        editHeaders(mission.revision_id, key),
      ),
    )
    verify(
      result.id === mission.id && result.revision_id === mission.revision_id,
    )
    return result
  },
  async assemble(
    pid: string,
    mission: Mission,
    chosen: PickList,
    view?: Selection,
  ) {
    const selected = studioValue(picks, chosen)
    const binding = view && studioValue(selection, view)
    if (binding)
      verify(
        !!mission.scope.inspect_id &&
          binding.keep.every(
            (id) =>
              mission.scope.targets.includes(id) &&
              !mission.steps.some((s) => s.target_id === id),
          ),
      )
    const result = studioValue(
      assembly,
      await apiClient.post<unknown>(
        item(pid, mission.id) + '/assembly',
        { picks: selected, ...binding },
        editHeaders(mission.revision_id),
      ),
    )
    const ids = selected.map(
      (p) => mission.steps.find((s) => s.shoot_id === p.shoot_id)?.target_id,
    )
    if (binding) ids.push(...binding.keep)
    verify(
      result.base === mission.revision_id &&
        ids.every(Boolean) &&
        result.impact.placements.every((p) => ids.includes(p.id)),
    )
    return result
  },
}
