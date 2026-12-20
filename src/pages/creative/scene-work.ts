import type {
  SceneRun,
  RunMode,
  Field,
  Unit,
  RunPlan,
} from '@/api/creative-runs'
import type { Cue } from '@/api/creative-script'
import { firstPending, TARGET_LIMIT } from '@/api/creative-runs'
import type { Block, Tree } from './scene-tree'
import type { Segment } from './timeline'

export const modes = {
  preview: 'runPreview',
  script: 'runScript',
  voice: 'runVoice',
} as const
export const modeTitles = {
  preview: 'runPreviewName',
  script: 'runScriptName',
  voice: 'runVoiceName',
} as const
export const descriptions = {
  preview: 'runPreviewHint',
  script: 'runScriptHint',
  voice: 'runVoiceHint',
} as const
export const shared = {
  notes: 'runNotes',
  roles: 'runRoles',
  dialogue: 'runDialogue',
} as const satisfies Record<Field, string>
export const statuses = {
  queued: 'runQueued',
  running: 'runRunning',
  pausing: 'runPausing',
  stopping: 'runStopping',
  paused: 'runPaused',
  complete: 'runComplete',
  partial: 'runPartial',
  stopped: 'runStopped',
} as const satisfies Record<SceneRun['state'], string>
export const progress = {
  pending: 'runPending',
  active: 'runActive',
  ready: 'runReady',
  failed: 'runFailed',
  uncertain: 'runUncertain',
} as const satisfies Record<Unit['state'], string>
export type Target = { id: string; block: Block; shot: Segment; cue?: Cue }
export type Intent = { mode: RunMode; target?: string; targets?: string[] }
export const waiting = (r: SceneRun) => r.state === 'paused'
export function targetList(tree: Tree, mode: RunMode): Target[] {
  if (mode === 'voice')
    return tree.blocks.flatMap((block) =>
      block.items.flatMap((shot) =>
        shot.clip.locked
          ? []
          : (shot.clip.script?.lines.map((cue) => ({
              block,
              shot,
              cue,
              id: cue.id,
            })) ?? []),
      ),
    )
  return Array.from(tree.scenes.values(), (block) => ({
    id: block.id,
    block,
    shot: block.items[0],
  }))
}
export function titleOf(target: Target) {
  return target.cue?.text ?? target.block.scene?.title ?? target.shot.shot.title
}
export function makeBatch(plan: RunPlan, size: number) {
  const first = firstPending(plan)
  const ready = plan.steps.slice(first)
  const max = Math.min(ready.length, plan.model ? 8 : TARGET_LIMIT)
  const count = Math.max(0, Math.min(max, Math.floor(size)))
  const now = ready.slice(0, count)
  const known = now.every((s) => s.estimate_micros != null)
  const cost = known
    ? now.reduce((n, s) => n + (s.estimate_micros ?? 0), 0)
    : null
  return { first, max, count, cost, later: ready.length - count, now }
}
