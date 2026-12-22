import { type Snapshot, type StudioCapabilities } from '@/api/creative-document'
import { isPortableRecipe, type SkillCard } from '@/api/creative-recipes'
import { libraryOf } from './desk'
import { subjects, type Subject } from './direction'
import type { Incoming, Transfer } from './use-transfer-address'
import type { Start } from './launch'
import { projectLink } from './recent'
import { compatible, initialKnobs, motionPreview } from './skill-model'
import { initialWindow } from './take-window'

export function transferLink(data: Snapshot, card: SkillCard, target: string) {
  const { project, revision } = data
  return (
    projectLink(project.id, revision.branch_id) +
    '&' +
    new URLSearchParams({
      transfer: card.id,
      series: card.series_id,
      base: revision.id,
      target,
    }).toString()
  )
}

export function trialTargets(
  data: Snapshot,
  caps: StudioCapabilities,
  card: SkillCard,
) {
  const recipe = card.package.recipe
  if (!caps.media || !caps.skills || !caps.shoots || !isPortableRecipe(card))
    return []
  return subjects(data.revision, caps, libraryOf(data.assets))
    .filter((source) => compatible(recipe, source))
    .map((source) => {
      const range = initialWindow(source.length, 0)
      const plan = motionPreview(
        recipe,
        initialKnobs(source, recipe),
        source,
        range,
      )
      return { source, range, plan }
    })
}

export function transferStart(
  data: Snapshot,
  caps: StudioCapabilities,
  request: Transfer,
  card: SkillCard,
): Start | undefined {
  if (
    request.base !== data.revision.id ||
    card.id !== request.edition ||
    card.series_id !== request.series
  )
    return
  const found = trialTargets(data, caps, card).find(
    ({ source }) => source.id === request.target,
  )
  if (!found || found.plan.error) return
  const { source } = found
  return {
    mode: source.clip ? 'cut' : 'board',
    pid: data.project.id,
    branch: data.revision.branch_id,
    goal: '',
    transfer: { ...request, frame: source.start },
  }
}

export function incomingChoice(
  incoming: Incoming | undefined,
  revision: string,
  source: Subject,
) {
  return incoming && incoming.base === revision && incoming.target === source.id
    ? incoming.edition
    : undefined
}
