import type { Graph, IElementEvent } from '@antv/g6'
import { typeName } from '../graph-text'

export interface GraphTooltipData {
  id: string
  title: string
  subtitle?: string
  description?: string
  x: number
  y: number
}

function getPointerPosition(event: IElementEvent, container: HTMLElement) {
  const { left, top } = container.getBoundingClientRect()
  const client = event.client

  return {
    x: Math.max((client?.x ?? left) - left, 0),
    y: Math.max((client?.y ?? top) - top, 0),
  }
}

export function getGraphTooltipData(
  graph: Graph,
  event: IElementEvent,
  container: HTMLElement,
): GraphTooltipData | null {
  const id = event.target?.id
  if (!id) return null

  const elementId = String(id)
  const elementType = graph.getElementType(elementId)
  const position = getPointerPosition(event, container)

  if (elementType === 'node') {
    const node = graph.getNodeData(elementId)
    const data = node.data ?? {}
    return {
      id: elementId,
      title: String(data.label ?? node.id),
      subtitle: typeName(String(data.entityType ?? '')) || undefined,
      description:
        typeof data.description === 'string' ? data.description : undefined,
      ...position,
    }
  }

  if (elementType === 'edge') {
    const { data, source, target } = graph.getEdgeData(elementId)
    const nameOf = (id: string) => String(graph.getNodeData(id).data?.label)
    const ends = `${nameOf(source)} · ${nameOf(target)}`
    return {
      id: elementId,
      title: String(data?.label || ends),
      subtitle: data?.label ? ends : undefined,
      ...position,
    }
  }

  if (elementType === 'combo') {
    const combo = graph.getComboData(elementId)
    return {
      id: elementId,
      title: String(combo.data?.label ?? combo.id),
      ...position,
    }
  }

  return null
}

interface GraphTooltipProps {
  data: GraphTooltipData | null
}

export function GraphTooltip({ data }: GraphTooltipProps) {
  if (!data) return null

  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 w-max max-w-[min(16rem,calc(100%-1rem))] rounded-radius-lg border border-line-subtle bg-raised px-3 py-2 text-sm text-fg shadow-elevation-high"
      style={{
        left: `clamp(0.5rem, ${data.x + 12}px, 100% - 16.5rem)`,
        top: `clamp(4rem, ${data.y}px, 100% - 4rem)`,
        transform: 'translateY(-50%)',
      }}
    >
      <div className="truncate font-semibold">{data.title}</div>
      {data.subtitle && (
        <div className="mt-0.5 truncate text-xs text-fg-subtle">
          {data.subtitle}
        </div>
      )}
      {data.description && (
        <p className="mt-1 line-clamp-3 text-xs leading-relaxed break-words text-fg-muted">
          {data.description}
        </p>
      )}
    </div>
  )
}
