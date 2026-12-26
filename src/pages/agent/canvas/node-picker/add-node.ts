import type { XYPosition } from '@xyflow/react'
import { Position } from '@xyflow/react'
import { NodeHandleId, Operator } from '../../constant'
import type { AgentInstanceContextType } from '../../context'
import { newCategory } from '../../form/categorize/new-category'
import useGraphStore from '../../store'
import { generateSwitchHandleText } from '../../utils'
import {
  downstreamOf,
  freePlace,
  moveNodes,
  placeBeside,
  placeBetween,
  sizeForOperator,
  withNotes,
} from '../../utils/place-node'
import type { PickerTarget } from '../canvas-state'

type AddCanvasNode = AgentInstanceContextType['addCanvasNode']

/** Puts a new node on the edge: both halves are joined to it again through
 * the store, which keeps a Switch's own list of targets in step. */
function insertOnEdge(
  operator: Operator,
  edgeId: string,
  addCanvasNode: AddCanvasNode,
) {
  const graph = useGraphStore.getState()
  const edge = graph.edges.find((item) => item.id === edgeId)
  if (!edge) return undefined
  const room = placeBetween(
    graph.nodes,
    graph.edges,
    edge,
    sizeForOperator(operator),
  )
  if (!room) return undefined

  if (room.nodes !== graph.nodes) graph.setNodes(room.nodes)
  const id = addCanvasNode(operator, {
    position: Position.Right,
    place: room.place,
  })()
  if (!id) return undefined

  let way: string = NodeHandleId.Start
  if (operator === Operator.Switch) way = generateSwitchHandleText(0)
  if (operator === Operator.Categorize) {
    // It starts without categories, and so without a way out.
    const category = newCategory()
    way = category.uuid
    graph.updateNodeForm(id, { items: [category] })
  }
  graph.deleteEdgeById(edge.id)
  graph.addEdge({
    source: edge.source,
    sourceHandle: edge.sourceHandle ?? null,
    target: id,
    targetHandle: NodeHandleId.End,
  })
  graph.addEdge({
    source: id,
    sourceHandle: way,
    target: edge.target,
    targetHandle: edge.targetHandle ?? null,
  })
  return id
}

function insert(
  operator: Operator,
  target: PickerTarget,
  addCanvasNode: AddCanvasNode,
  centre: XYPosition,
) {
  const { nodes, getNode, addEdge } = useGraphStore.getState()
  const size = sizeForOperator(operator)
  switch (target.kind) {
    case 'edge':
      return insertOnEdge(operator, target.edgeId, addCanvasNode)
    case 'handle': {
      const { source } = target
      const node = getNode(source.nodeId)
      if (!node) return undefined
      const before = source.type === 'target'
      const place = placeBeside(nodes, node, size, before)
      const id = addCanvasNode(
        operator,
        before ? { position: Position.Right, place } : { ...source, place },
      )()
      if (before && id)
        addEdge({
          source: id,
          sourceHandle: NodeHandleId.Start,
          target: source.nodeId,
          targetHandle: source.id ?? null,
        })
      return id
    }
    case 'drop': {
      const holder = getNode(target.placeholderId)
      if (!holder) return undefined
      const { position, parentId } = holder
      return addCanvasNode(operator, {
        position: Position.Right,
        place: { position, parentId },
      })()
    }
    case 'canvas':
      return target.point
        ? addCanvasNode(operator)({
            clientX: target.point.x,
            clientY: target.point.y,
          })
        : addCanvasNode(operator, {
            position: Position.Right,
            place: { position: freePlace(nodes, { position: centre }, size) },
          })()
  }
}

/** A container is held by the middle of its top edge, so it widens to both
 * sides. Put its left edge back, and move what follows it out of the way. */
function settleContainer(id: string, width: number) {
  const { nodes, edges, getNode, setNodes } = useGraphStore.getState()
  const growth = (getNode(id)?.width ?? width) - width
  if (growth <= 0) return
  const after = downstreamOf(nodes, edges, id)
  after.delete(id)
  setNodes(
    moveNodes(
      moveNodes(nodes, new Set([id]), { x: growth / 2, y: 0 }),
      withNotes(nodes, after),
      { x: growth, y: 0 },
    ),
  )
}

/**
 * Adds the picked operator where the picker was asked to, joined to what it
 * was opened from, and selects it. Returns its id, or undefined when the place
 * is gone. `centre` is the middle of the visible canvas.
 */
export function addPickedNode(
  operator: Operator,
  target: PickerTarget,
  addCanvasNode: AddCanvasNode,
  centre: XYPosition,
) {
  const widths = new Map(
    useGraphStore.getState().nodes.map((node) => [node.id, node.width]),
  )
  const id = insert(operator, target, addCanvasNode, centre)
  if (!id) return undefined

  const graph = useGraphStore.getState()
  const container = graph.getParentIdById(id)
  const width = container && widths.get(container)
  if (container && width) settleContainer(container, width)

  graph.selectNodeIds([id])
  if (graph.edges.some((edge) => edge.selected))
    graph.setEdges(
      graph.edges.map((edge) =>
        edge.selected ? { ...edge, selected: false } : edge,
      ),
    )
  return id
}
