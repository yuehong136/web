import { useQuery } from '@tanstack/react-query'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import type { SkillRecipe } from '@/api/creative-recipes'
import type { ShootModel } from '@/api/creative-shoots'
import { studioSkills } from '@/api/creative-skills'
import { useSession } from './session'
import { useSetup } from './shoot-store'
import { Cost, RateSource } from './take-approval'
import { Problem, useText } from './common'
import { compatible } from './skill-model'

type GuidedRecipe = Extract<SkillRecipe, { guide: string }>
export function SkillEstimate({
  recipe,
  model,
}: {
  recipe: GuidedRecipe
  model: Pick<ShootModel, 'id' | 'name' | 'instance'>
}) {
  const tx = useText()
  const { owner, pid, data } = useSession()
  const source = useSetup((s) => s.source)
  const start = useSetup((s) => s.range.start)
  const end = useSetup((s) => s.range.end)
  const durationKey = start + '-' + end
  const settled = useDebouncedValue(durationKey, 250)
  const ready = compatible(recipe, source) && !source.locked
  const input = {
    revision_id: data.revision.id,
    target_id: source.id,
    tool: recipe.tool,
    model_id: model.id,
    start,
    end,
  }
  const check = useQuery({
    queryKey: ['creative', owner, 'skill-check', pid, input],
    enabled: ready && settled === durationKey,
    queryFn: ({ signal }) => studioSkills.inspect(pid, input, signal),
    staleTime: 30000,
    gcTime: 30000,
    retry: false,
  })
  if (!ready)
    return (
      <small>
        {tx(source.locked ? 'placement_locked' : 'skDifferentTarget')}
      </small>
    )
  if (check.error) return <Problem reason={check.error} />
  if (!check.data || settled !== durationKey)
    return <small>{tx('loading')}</small>
  const info = check.data
  if (info.model !== model.name || info.instance !== model.instance)
    return <small className="sk-alert">{tx('skill_rebind')}</small>
  return (
    <small className="sk-estimate">
      <strong>
        <Cost cost={info.cost} />
      </strong>
      {info.cost.source && (
        <>
          {' '}
          · <RateSource value={info.cost.source} />
        </>
      )}
      {info.route === 'whole' && <> · {info.size.join(' × ')}</>}
      {info.route === 'first' && (
        <> · {tx('skSeconds', { seconds: info.seconds })}</>
      )}
    </small>
  )
}
