import { z } from 'zod'
import { APIError, apiClient } from '@/api/client'
import {
  projectPath,
  studioPart,
  studioConfig,
  studioValue,
} from '@/api/creative'
import { studioId } from '@/api/creative-document'
import { projectMission, type Mission } from '@/api/creative-missions'

const capacity = 256
const count = z.number().int().min(0).max(36)
const event = z.strictObject({
  seq: z.number().int().positive(),
  at: z.string().datetime({ offset: true }),
  state: projectMission.shape.state,
  action: z.enum(['resume', 'restart_local']).nullable(),
  target_id: studioId.nullable(),
  completed: count,
  pending: count,
})
const page = z.strictObject({
  mission_id: studioId,
  branch_id: studioId,
  revision_id: studioId,
  cursor: z.number().int().nonnegative(),
  truncated: z.boolean(),
  events: z.array(event).max(capacity),
})
export type MissionTrail = z.infer<typeof page>
function verify(ok: boolean): asserts ok {
  if (!ok) throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'run_changed')
}

export async function missionActivity(
  pid: string,
  branch: string,
  mission: Mission,
  previous?: MissionTrail,
  signal?: AbortSignal,
): Promise<MissionTrail> {
  const belongs = (p: MissionTrail) =>
    p.mission_id === mission.id &&
    p.revision_id === mission.revision_id &&
    p.branch_id === branch
  verify(!previous || belongs(previous))
  const after = previous?.cursor ?? 0
  const data = studioValue(
    page,
    await apiClient.get<unknown>(
      projectPath(pid) +
        '/missions/' +
        studioPart(mission.id) +
        '/events?branch_id=' +
        studioPart(branch) +
        '&after=' +
        after,
      { ...studioConfig, signal },
    ),
  )
  verify(
    belongs(data) && data.cursor >= Math.max(after, mission.event_seq ?? 0),
  )
  const first = data.cursor - data.events.length + 1
  verify(
    data.truncated
      ? first > after + 1 && data.events.length === capacity
      : first === after + 1,
  )
  for (const [i, e] of data.events.entries()) {
    const active = e.target_id !== null
    const item =
      active && mission.steps.find((s) => s.target_id === e.target_id)
    verify(
      e.seq === first + i &&
        (!active ||
          (!!item &&
            !item.reused &&
            ['running', 'pausing', 'stopping'].includes(e.state))),
    )
    verify(e.completed + e.pending + Number(active) <= mission.steps.length)
    if (e.action === 'resume') verify(e.state === 'queued' && e.pending > 0)
    if (e.action === 'restart_local')
      verify(
        e.state === 'running' &&
          !!item &&
          !mission.budget.calls &&
          !item.previous,
      )
    if (mission.kind === 'plan') verify(!e.action && !active)
    else {
      verify(!['ready', 'sending'].includes(e.state))
      if (e.state === 'complete') verify(e.completed === mission.steps.length)
    }
  }
  if (!previous || data.truncated) return data
  const events = previous.events.concat(data.events)
  return {
    ...data,
    truncated: previous.truncated || events.length > capacity,
    events: events.slice(-capacity),
  }
}
