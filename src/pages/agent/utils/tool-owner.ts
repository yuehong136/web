import type { Edge } from '@xyflow/react'
import { Operator } from '../constant'
import type { RAGFlowNodeType } from '../types'

interface ToolConfig extends Record<string, unknown> {
  id?: string
  component_name?: string
  name?: string
  description?: string
}

interface McpConfig extends Record<string, unknown> {
  mcp_id?: string
}

export function findToolOwner(
  nodes: RAGFlowNodeType[],
  edges: Edge[],
  nodeId: string,
) {
  const current = nodes.find((node) => node.id === nodeId)
  // A standalone tool form is given its agent directly. A canvas tool box
  // must have exactly one incoming owner.
  if (current?.data.label === Operator.Agent) return current
  if (current?.data.label !== Operator.Tool) return
  const incoming = edges.filter((edge) => edge.target === nodeId)
  if (incoming.length !== 1) return
  return nodes.find(
    (node) =>
      node.id === incoming[0].source && node.data.label === Operator.Agent,
  )
}

// Tool IDs are local to the connected agent. Never guess by title, position,
// or whichever agent appears first when the graph is incomplete.
export function findOwnedTool(owner: RAGFlowNodeType | undefined, id: string) {
  const form = owner?.data.form
  if (!id || !form) return
  const tools: ToolConfig[] = Array.isArray(form.tools) ? form.tools : []
  const servers: McpConfig[] = Array.isArray(form.mcp) ? form.mcp : []
  const matches = [
    ...tools.flatMap((tool, toolIndex) =>
      tool?.id === id ? [{ tool, toolIndex }] : [],
    ),
    ...servers.flatMap((mcp, mcpIndex) =>
      mcp?.mcp_id === id ? [{ mcp, mcpIndex }] : [],
    ),
  ]
  return matches.length === 1 ? matches[0] : undefined
}
