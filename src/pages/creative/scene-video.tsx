import { useQuery } from '@tanstack/react-query'
import { sceneRuns, type SceneRun, type Unit } from '@/api/creative-runs'
import { useSession } from './session'
import { useText } from './common'
import { useObjectUrl } from './media'
import { ReviewRoom } from './review-room'
import type { Segment } from './timeline'
import { secs } from './dialogue-clock'

export function SceneVideo({
  run,
  unit,
  close,
  items,
  onEdit,
  name,
}: {
  run: SceneRun
  unit: Unit
  close: () => void
  name: string
  items?: Segment[]
  onEdit?: () => void
}) {
  const { owner, pid } = useSession(),
    tx = useText()
  const query = useQuery({
    queryKey: ['creative', owner, pid, 'scene-preview', run.id, unit.target_id],
    queryFn: ({ signal }) =>
      sceneRuns.content(pid, run.id, unit.target_id, signal),
    gcTime: 0,
    retry: false,
    staleTime: Infinity,
  })
  const url = useObjectUrl(query.data)
  return (
    <ReviewRoom
      name={name}
      file={'Cairvo-' + run.id.slice(0, 8) + '-' + unit.target_id.slice(0, 8)}
      source={url}
      revision={run.revision_id}
      items={items}
      onEdit={onEdit}
      error={query.error}
      retry={() => void query.refetch()}
      note={[
        tx('lineDuration', { n: secs(unit.samples) }),
        tx(unit.cached ? 'runCache' : 'runFreshRender'),
      ].join(' · ')}
      close={close}
    />
  )
}
