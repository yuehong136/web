import type { Edge, XYPosition } from '@xyflow/react'
import { humanId } from 'human-id'
import omit from 'lodash/omit.js'
import { NodeHandleId, Operator, SwitchElseTo } from '../constant'
import { fixedChunkers } from '../constant/fixed-chunkers'
import {
  clampIterationChildPosition,
  isIterationContainerNode,
  isIterationStartNode,
} from '../iteration-layout'
import type { IGraph, RAGFlowNodeType } from '../types'
import { duplicateNodeForm, generateSwitchHandleText } from '../utils'
import { withOwnedNodes } from './delete-node'

/** The entry of a flow, and the picker's stand-in. */
const NEVER_COPIED = new Set<string>([
  Operator.Begin,
  Operator.File,
  Operator.Placeholder,
])

/** The node picker offers each of these once per pipeline. */
const ONE_PER_CANVAS = new Set<string>([
  Operator.Parser,
  Operator.Tokenizer,
  Operator.TokenChunker,
  Operator.TitleChunker,
  ...fixedChunkers,
])

/** Copied nodes with the edges between them. */
export interface NodeCopy extends IGraph {
  /** Where the nodes that were in a container are on the canvas. */
  origins: Record<string, XYPosition>
}

const widthOf = (node: RAGFlowNodeType) =>
  node.width ?? node.measured?.width ?? 0
const heightOf = (node: RAGFlowNodeType) =>
  node.height ?? node.measured?.height ?? 0

/** Positions of nodes in a container count from its top left corner, while a
 * node's own position is the middle of its top edge. */
const containerCorner = (container: RAGFlowNodeType): XYPosition => ({
  x: container.position.x - widthOf(container) / 2,
  y: container.position.y,
})

function isOver(container: RAGFlowNodeType, point: XYPosition) {
  const { x, y } = subtract(point, containerCorner(container))
  return x >= 0 && x <= widthOf(container) && y >= 0 && y <= heightOf(container)
}

const add = (a: XYPosition, b: XYPosition) => ({ x: a.x + b.x, y: a.y + b.y })
const subtract = (a: XYPosition, b: XYPosition) => ({
  x: a.x - b.x,
  y: a.y - b.y,
})

/** Takes the nodes with everything that belongs to them. Null when none of
 * them can exist twice. */
export function copyNodes(graph: IGraph, ids: string[]): NodeCopy | null {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const taken = withOwnedNodes(graph.nodes, graph.edges, ids)
  const owner = new Map(
    graph.edges.flatMap((edge) =>
      edge.sourceHandle === NodeHandleId.Tool
        ? [[edge.target, edge.source] as const]
        : [],
    ),
  )
  const nodes = graph.nodes.filter((node) => {
    if (!taken.has(node.id) || NEVER_COPIED.has(node.data.label)) return false
    // A start node or a tool node is a part of its owner, never a node alone.
    if (isIterationStartNode(node)) return taken.has(node.parentId ?? '')
    if (node.data.label === Operator.Tool)
      return taken.has(owner.get(node.id) ?? '')
    return true
  })
  if (!nodes.length) return null

  const copied = new Set(nodes.map((node) => node.id))
  const origins: NodeCopy['origins'] = {}
  for (const node of nodes) {
    const container = node.parentId ? byId.get(node.parentId) : undefined
    if (container && !copied.has(container.id))
      origins[node.id] = add(containerCorner(container), node.position)
  }
  return {
    nodes,
    edges: graph.edges.filter(
      (edge) => copied.has(edge.source) && copied.has(edge.target),
    ),
    origins,
  }
}

/** Points references such as `{Agent:Id@content}` at the new nodes. */
function remap(value: unknown, ids: Map<string, string>): unknown {
  if (typeof value === 'string') {
    if (ids.has(value)) return ids.get(value)
    let text = value
    for (const [from, to] of ids)
      if (text.includes(from)) text = text.replaceAll(`${from}@`, `${to}@`)
    return text
  }
  if (Array.isArray(value)) return value.map((item) => remap(item, ids))
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, remap(item, ids)]),
    )
  return value
}

/** A branch may lead only where the copy has an edge. The other branching
 * nodes read their targets from the edges when the canvas is saved. */
function withBranches(node: RAGFlowNodeType, edges: Edge[]): RAGFlowNodeType {
  if (node.data.label !== Operator.Switch) return node
  const targets = (handle: string) =>
    edges.flatMap((edge) =>
      edge.source === node.id && edge.sourceHandle === handle
        ? [edge.target]
        : [],
    )
  const form = node.data.form as { conditions?: object[] }
  return {
    ...node,
    data: {
      ...node.data,
      form: {
        ...omit(form, ['end_cpn_id']),
        conditions: form.conditions?.map((condition, index) => ({
          ...condition,
          to: targets(generateSwitchHandleText(index)),
        })),
        [SwitchElseTo]: targets(SwitchElseTo),
      },
    },
  } as RAGFlowNodeType
}

/** `Agent_2` copies to the first free of `Agent_1`, `Agent_2`, `Agent_3`… */
function freeName(name: string, names: Set<string>) {
  const base = name.replace(/_\d+$/, '')
  let index = 1
  while (names.has(`${base}_${index}`)) index += 1
  const free = `${base}_${index}`
  names.add(free)
  return free
}

export interface PastePlace {
  /** Moves every copied node by this much, keeping their arrangement. */
  offset: XYPosition
  /** Or puts the arrangement here, in canvas coordinates. Nodes that belong
   * to a container follow only when this is over their container. */
  at?: XYPosition
}

/**
 * Adds a copy to the graph. Nodes that were taken out of a container go back
 * into it for as long as it exists. `skipped` lists what the canvas may hold
 * only once and already has.
 */
export function pasteNodes(graph: IGraph, copy: NodeCopy, place: PastePlace) {
  const live = new Map(graph.nodes.map((node) => [node.id, node]))
  const present = new Set(graph.nodes.map((node) => node.data.label as string))
  const copied = new Set(copy.nodes.map((node) => node.id))
  const isInside = (node: RAGFlowNodeType) =>
    !!node.parentId && copied.has(node.parentId)
  const containerOf = (node: RAGFlowNodeType) =>
    node.parentId && !isInside(node) ? live.get(node.parentId) : undefined

  const skipped: RAGFlowNodeType[] = []
  const pasted = copy.nodes.filter((node) => {
    const { label } = node.data
    if (ONE_PER_CANVAS.has(label)) {
      if (present.has(label)) {
        skipped.push(node)
        return false
      }
      present.add(label)
    }
    return (
      label !== Operator.ExitLoop ||
      isInside(node) ||
      containerOf(node)?.data.label === Operator.Loop
    )
  })
  const ids = new Map(
    pasted.map((node) => [node.id, `${node.data.label}:${humanId()}`]),
  )
  const edges = copy.edges.flatMap((edge): Edge[] => {
    const source = ids.get(edge.source)
    const target = ids.get(edge.target)
    if (!source || !target) return []
    return [
      {
        ...edge,
        id: `xy-edge__${source}${edge.sourceHandle ?? ''}-${target}${edge.targetHandle ?? ''}`,
        source,
        target,
        selected: false,
      },
    ]
  })

  // The arrangement is placed by the middle of its top edge.
  const outer = pasted.filter((node) => !isInside(node))
  const origin = (node: RAGFlowNodeType) =>
    copy.origins[node.id] ?? node.position
  const xs = outer.map((node) => origin(node).x)
  const ys = outer.map((node) => origin(node).y)
  const offset = place.at
    ? subtract(place.at, {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: Math.min(...ys),
      })
    : place.offset

  const names = new Set(graph.nodes.map((node) => node.data.name))
  const containers = new Set<string>()
  const nodes = pasted.map((node) => {
    const label = node.data.label
    const data = duplicateNodeForm(node.data)
    const next = {
      ...omit(node, ['measured', 'dragging', 'resizing']),
      id: ids.get(node.id)!,
      selected: !isInside(node),
      data: {
        ...data,
        form: remap(data.form, ids),
        name: isIterationStartNode(node)
          ? node.data.name
          : freeName(node.data.name || label, names),
      },
    } as RAGFlowNodeType
    if (isInside(node)) return { ...next, parentId: ids.get(node.parentId!) }

    const container = containerOf(node)
    if (!container)
      return {
        ...omit(next, ['parentId', 'extent']),
        position: add(origin(node), offset),
      }
    containers.add(container.id)
    const follows = !place.at || isOver(container, place.at)
    const local = subtract(
      add(origin(node), follows ? offset : place.offset),
      containerCorner(container),
    )
    return {
      ...next,
      position: isIterationContainerNode(container)
        ? clampIterationChildPosition(local)
        : local,
    }
  }) as RAGFlowNodeType[]

  return {
    nodes: nodes.map((node) => withBranches(node, edges)),
    edges,
    /** Containers that were given new nodes and may have to grow. */
    containers: [...containers],
    skipped,
  }
}
