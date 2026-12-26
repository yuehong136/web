import type { KnowledgeGraph } from '@/types/api'

export type GraphNode = KnowledgeGraph['nodes'][number]
export type GraphEdge = KnowledgeGraph['edges'][number]

/** Compared by identity: choosing the same thing again brings it into view. */
export interface GraphSelection {
  type: 'node' | 'edge'
  id: string
}

export enum LayoutMode {
  COMBO = 'combo',
  FORCE = 'force',
}
