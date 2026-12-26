import type { Edge } from '@xyflow/react'
import { NodeHandleId, Operator } from '../constant'

import type { RAGFlowNodeType } from '../types'
import { isIterationStartNode } from '../iteration-layout'

/** `ids` with everything that belongs to them: the children of a container,
 * an agent's tool node and its sub-agents. Normal output edges do not make a
 * node part of its source. */
export function withOwnedNodes(
  nodes: RAGFlowNodeType[],
  edges: Edge[],
  ids: string[],
) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const owned = new Map<string, string[]>()
  function own(parent: string, id: string) {
    const children = owned.get(parent) ?? []
    children.push(id)
    owned.set(parent, children)
  }
  for (const node of nodes) {
    if (node.parentId) own(node.parentId, node.id)
  }
  for (const edge of edges) {
    if (byId.get(edge.source)?.data.label !== Operator.Agent) continue
    if (
      edge.sourceHandle === NodeHandleId.Tool ||
      (edge.sourceHandle === NodeHandleId.AgentBottom &&
        byId.get(edge.target)?.data.label === Operator.Agent)
    ) {
      own(edge.source, edge.target)
    }
  }

  const pending = [...ids]
  const all = new Set<string>()
  for (const id of pending) {
    if (!byId.has(id) || all.has(id)) continue
    all.add(id)
    for (const child of owned.get(id) ?? []) pending.push(child)
  }
  return all
}

/** The same ownership rules apply to menu actions and React Flow's keyboard
 * deletion. */
export function canvasDeletion(
  nodes: RAGFlowNodeType[],
  edges: Edge[],
  requestedNodes: string[],
  requestedEdges: string[] = [],
) {
  const requested = new Set(requestedNodes)
  const removed = withOwnedNodes(
    nodes,
    edges,
    nodes.flatMap((node) =>
      requested.has(node.id) &&
      node.deletable !== false &&
      node.data.label !== Operator.Begin &&
      !isIterationStartNode(node)
        ? [node.id]
        : [],
    ),
  )
  const explicit = new Set(requestedEdges)
  return {
    nodes: nodes.filter((node) => removed.has(node.id)),
    edges: edges.filter(
      (edge) =>
        removed.has(edge.source) ||
        removed.has(edge.target) ||
        (explicit.has(edge.id) &&
          edge.deletable !== false &&
          (!requestedNodes.length || !!edge.selected)),
    ),
  }
}

// 判断节点是否是Agent的子节点
export function isBottomSubAgent(edges: Edge[], nodeId?: string) {
  const edge = edges.find(
    (x) => x.target === nodeId && x.targetHandle === NodeHandleId.AgentTop,
  )
  return !!edge
}

// 判断节点是否有子Agent或Tool
export function hasSubAgentOrTool(edges: Edge[], nodeId?: string) {
  const edge = edges.find(
    (x) =>
      x.source === nodeId &&
      (x.sourceHandle === NodeHandleId.Tool ||
        x.sourceHandle === NodeHandleId.AgentBottom),
  )
  return !!edge
}

// 判断节点是否有子Agent
export function hasSubAgent(edges: Edge[], nodeId?: string) {
  const edge = edges.find(
    (x) => x.source === nodeId && x.sourceHandle === NodeHandleId.AgentBottom,
  )
  return !!edge
}
