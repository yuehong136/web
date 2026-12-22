import type { ComponentType } from 'react'
import { useParams, type RouteObject } from 'react-router-dom'
import { CORE_SKILLS as core } from '@/api/skill-protocol'
import { routeMeta } from '@/components/layout/route-meta'

/** A skill page starts over when the space or the skill in the address changes. */
function keyedBySkill(Page: ComponentType): ComponentType {
  return function SkillRoute() {
    const params = useParams()
    return <Page key={`${params.spaceId || ''}/${params.skillId || ''}`} />
  }
}

const skillPage = (
  load: () => Promise<ComponentType>,
): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: keyedBySkill(await load()) }),
})

const spaces = core
  ? () => import('./core/core-spaces-page').then((m) => m.CoreSpacesPage)
  : () => import('./skill-spaces-page').then((m) => m.SkillSpacesPage)
const space = core
  ? () => import('./core/core-space-page').then((m) => m.CoreSpacePage)
  : () => import('./skill-space-page').then((m) => m.SkillSpacePage)
const detail = core
  ? () => import('./core/core-detail-page').then((m) => m.CoreDetailPage)
  : () => import('./skill-detail-page').then((m) => m.SkillDetailPage)

export const skillRoutes: RouteObject[] = [
  {
    path: '/skills',
    handle: routeMeta('knowledge', 'skills'),
    ...skillPage(spaces),
  },
  {
    path: '/skills/:spaceId',
    handle: routeMeta('knowledge', 'skillSpace'),
    ...skillPage(space),
  },
  {
    path: '/skills/:spaceId/skills/:skillId',
    handle: routeMeta('knowledge', 'skillDetail'),
    ...skillPage(detail),
  },
]
