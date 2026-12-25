/**
 * Names that people gave to nodes and fields in the version that a run uses.
 * The protocol sends ids only, so a name that cannot be found stays an id.
 */
export interface ReleaseLabels {
  node: (componentId: string) => string
  field: (componentId: string, field: string) => string
}

const at = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>(
    (found, key) =>
      typeof found === 'object' && found !== null
        ? (found as Record<string, unknown>)[key]
        : undefined,
    value,
  )

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined

function parsed(dsl: unknown): unknown {
  if (typeof dsl !== 'string') return dsl
  try {
    return JSON.parse(dsl) as unknown
  } catch {
    return undefined
  }
}

export function releaseLabels(version: unknown): ReleaseLabels {
  const dsl = parsed(at(version, 'dsl'))
  const nodes = at(dsl, 'graph', 'nodes')
  const node = (id: string) =>
    (Array.isArray(nodes) ? (nodes as unknown[]) : []).find(
      (one) => at(one, 'id') === id,
    )
  return {
    node: (id) => text(at(node(id), 'data', 'name')) ?? id,
    field: (id, field) =>
      text(
        at(dsl, 'components', id, 'obj', 'params', 'inputs', field, 'name'),
      ) ?? field,
  }
}
