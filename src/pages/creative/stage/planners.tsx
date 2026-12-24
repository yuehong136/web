import { useQuery } from '@tanstack/react-query'
import { jobs } from '@/api/creative-jobs'
import { useText } from '@/pages/creative/common'
import { useSession } from '@/pages/creative/session'
import { Menu } from '@/pages/creative/stage/fields'

export function usePlanners() {
  const { owner, caps } = useSession()
  return useQuery({
    queryKey: ['creative', owner, 'planners'],
    queryFn: ({ signal }) => jobs.planners(signal),
    enabled: caps.planner,
    retry: false,
    refetchOnWindowFocus: false,
  })
}
type Model = Awaited<ReturnType<typeof jobs.planners>>['items'][number]

// A remembered model that is gone is never replaced quietly.
export const chosenModel = (models: Model[], id: string) =>
  models.find((m) => m.id === id) ?? (id ? undefined : models[0])
export const modelName = (model: Model | undefined) =>
  model ? model.name + ' · ' + model.instance : ''

export function ModelMenu({
  models,
  value,
  change,
}: {
  models: Model[]
  value: Model | undefined
  change: (id: string) => void
}) {
  const tx = useText()
  return (
    <Menu
      items={models.map((m) => m.id)}
      label={tx('model')}
      value={value?.id ?? ''}
      format={(id) => modelName(models.find((m) => m.id === id))}
      onChange={change}
    />
  )
}
