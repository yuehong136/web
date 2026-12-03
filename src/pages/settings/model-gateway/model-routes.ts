import type {
  GatewayCatalogModel,
  GatewayModelRoute,
} from '@/api/model-gateway'

/**
 * Model routes: names that are no model here, and the model that answers
 * them. The server's rules are mirrored so a draft can be checked and tried
 * before it is saved; the server remains the judge.
 */
export const MAX_MODEL_ROUTES = 50

/** A call name with `*` in it; `[` and `]` are for Claude Code's "[1m]" mark. */
const PATTERN = /^[A-Za-z0-9*][A-Za-z0-9._:/@[\]*-]{0,127}$/

/** A rule being edited; `id` keeps its row stable while rules move. */
export interface RouteDraft extends GatewayModelRoute {
  id: number
}

export type RouteProblem = 'pattern' | 'duplicate' | 'model'

export const routeDrafts = (routes: GatewayModelRoute[] = []): RouteDraft[] =>
  routes.map((route, id) => ({ id, ...route }))

export const routesOf = (drafts: RouteDraft[]): GatewayModelRoute[] =>
  drafts.map(({ pattern, model }) => ({ pattern: pattern.trim(), model }))

/** What keeps each rule from being saved, by draft id; the first problem of a rule. */
export function routeProblems(drafts: RouteDraft[]): Map<number, RouteProblem> {
  const problems = new Map<number, RouteProblem>()
  const seen = new Set<string>()
  for (const draft of drafts) {
    const pattern = draft.pattern.trim()
    // Patterns are told apart the way they match: without regard to case.
    const key = pattern.toLowerCase()
    if (!PATTERN.test(pattern)) problems.set(draft.id, 'pattern')
    else if (seen.has(key)) problems.set(draft.id, 'duplicate')
    else if (!draft.model) problems.set(draft.id, 'model')
    seen.add(key)
  }
  return problems
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** `*` stands for any run of characters; letters match in either case. */
export const routeMatches = (pattern: string, name: string): boolean =>
  new RegExp(`^${pattern.split('*').map(escaped).join('.*')}$`, 'is').test(name)

export type RouteAnswer =
  | { kind: 'model'; model: string }
  | { kind: 'route'; pattern: string; model: string }
  | { kind: 'none' }

/**
 * Which model a call to `name` reaches. A name an open model goes by always
 * wins; the rules are only asked about names that are no model. A closed
 * model is as invisible to callers as an unknown name.
 */
export function answerOf(
  name: string,
  models: GatewayCatalogModel[],
  routes: GatewayModelRoute[],
): RouteAnswer {
  if (models.some((model) => model.enabled && model.names.includes(name)))
    return { kind: 'model', model: name }
  const route = routes.find((item) => routeMatches(item.pattern.trim(), name))
  return route
    ? { kind: 'route', pattern: route.pattern.trim(), model: route.model }
    : { kind: 'none' }
}
