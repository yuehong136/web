export interface KnowledgeGraph {
  /** False when the two ends of a relation have no order. */
  directed?: boolean
  nodes: Array<{
    id: string
    label: string
    type: string
    properties: Record<string, unknown>
  }>
  edges: Array<{
    id: string
    source: string
    target: string
    label: string
    properties: Record<string, unknown>
  }>
}
