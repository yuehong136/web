import type { XYPosition } from '@xyflow/react'
import { Operator } from '../../constant'
import useGraphStore from '../../store'
import { getRelativePositionToIterationNode } from '../../utils'
import { insertProblem, type InsertProblem } from '../../utils/insert-rules'
import type { PickerTarget } from '../canvas-state'
import { agentGroups, pipelineGroups } from './catalogue'

const PROBLEM_KEYS = {
  nested: 'agent.canvas.picker.problem.nested',
  last: 'agent.canvas.picker.problem.last',
  afterSource: 'agent.canvas.picker.problem.afterSource',
  beforeTarget: 'agent.canvas.picker.problem.beforeTarget',
} as const satisfies Record<InsertProblem, string>

/** What the graph around the new node allows, as it is when the picker opens. */
export function describePlace(
  target: PickerTarget,
  toCanvas: (point: XYPosition) => XYPosition,
) {
  const { nodes, edges, getNode } = useGraphStore.getState()
  const edge =
    target.kind === 'edge'
      ? edges.find((item) => item.id === target.edgeId)
      : target.kind === 'drop'
        ? edges.find((item) => item.target === target.placeholderId)
        : undefined
  const before = target.kind === 'handle' && target.source.type === 'target'
  const handle =
    target.kind === 'handle' ? getNode(target.source.nodeId) : undefined
  const source = edge ? getNode(edge.source) : before ? undefined : handle
  const next =
    target.kind === 'edge' ? getNode(edge?.target) : before ? handle : undefined

  const containerId =
    target.kind === 'drop'
      ? getNode(target.placeholderId)?.parentId
      : target.kind === 'canvas'
        ? target.point &&
          getRelativePositionToIterationNode(nodes, toCanvas(target.point))
            ?.parentId
        : (source ?? next)?.parentId
  const container = getNode(containerId)?.data.label

  return {
    groups: () => agentGroups(container),
    pipelineGroups: (components: string[]) =>
      pipelineGroups({
        components,
        source: source?.data.label,
        present: new Set(nodes.map((node) => node.data.label)),
      }),
    /** Joining nodes on the canvas follows the rules for connections. A menu
     * on a handle has always offered every operator, so it keeps doing so. */
    problem(operator: Operator, name: string) {
      const problem = insertProblem(operator, {
        inContainer: !!container,
        source: target.kind === 'edge' ? source?.data.label : undefined,
        target: next?.data.label,
      })
      return (
        problem && {
          key: PROBLEM_KEYS[problem],
          values: {
            name,
            source: source?.data.name,
            target: next?.data.name,
          },
        }
      )
    },
  }
}
