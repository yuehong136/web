import isEqual from 'lodash/isEqual'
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
  async detail(pid: string, id: string, signal?: AbortSignal) {
    const value = studioValue(
      missionDetail,
      await apiClient.get<unknown>(item(pid, id), { ...studioConfig, signal }),
    )
    verify(value.mission.id === id)
    return value
  },
  async quote(pid: string, input: ProjectBrief) {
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
    verify(
      modelMatches(result.model, brief.model_id) &&
        result.context.language === s.language &&
        slots.length === s.targets.length + s.references.length &&
        slots.filter((slot) => slot.editable).length === s.targets.length,
    )
    const frames = slots.filter(
      (c) => c.kind === 'clip' && s.fields.includes('frames'),
    )
    verify(
      result.stills.length === frames.length &&
        frames.every((c, i) => c.image === i + 1),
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
          (!slot.image || frames.includes(slot)),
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
    const input = studioValue(projectDraft, { steps })
    const result = studioValue(
      batchOffer,
      await apiClient.post<unknown>(item(pid, plan.id) + '/preflight', input, {
        ...editHeaders(plan.revision_id, key),
        timeout: 180000,
      }),
    )
    const { entries, budget } = result
    verify(entries.length === input.steps.length)
    const sum = { usd_micros: 0, cny_micros: 0, unpriced: 0 }
    for (const { offer, direction: d } of entries) {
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
      const cost = offer.scope.cost
      if (!cost.calls) continue
      if (!cost.currency || cost.amount_micros === null)
        sum.unpriced += cost.calls
      else
        sum[cost.currency === 'USD' ? 'usd_micros' : 'cny_micros'] +=
          cost.amount_micros
    }
    verify(
      sum.usd_micros === budget.usd_micros &&
        sum.cny_micros === budget.cny_micros &&
        sum.unpriced === budget.unpriced &&
        budget.previous ===
          entries.some((e) => e.offer.scope.previous_unknown) &&
        budget.unknown ===
          entries.some((e) => e.offer.scope.cost.basis === 'unknown') &&
        budget.metered ===
          entries.some((e) =>
            ['estimate', 'metered'].includes(e.offer.scope.cost.basis),
          ),
    )
    return result
  },
  async batch(
    pid: string,
    plan: Mission,
    steps: Decision[],
    shoots: string[],
    auth: Permission,
    key: string,
  ) {
    const body = {
      draft: studioValue(projectDraft, { steps }),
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
  async assemble(pid: string, mission: Mission, chosen: PickList) {
    const selected = studioValue(picks, chosen)
    const result = studioValue(
      assembly,
      await apiClient.post<unknown>(
        item(pid, mission.id) + '/assembly',
        { picks: selected },
        editHeaders(mission.revision_id),
      ),
    )
    const ids = selected.map(
      (p) => mission.steps.find((s) => s.shoot_id === p.shoot_id)?.target_id,
    )
    verify(
      result.base === mission.revision_id &&
        ids.every(Boolean) &&
        result.impact.placements.every((p) => ids.includes(p.id)),
    )
    return result
  },
}
