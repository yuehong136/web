import { createContext, useContext, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export interface TraceNodeTarget {
  id: string
  type?: string
  name?: string
}

/** A saved run may refer to a node replaced or renamed in the current draft. */
export function matchesTraceNode(
  node: {
    id: string
    data: { label?: unknown; name?: unknown }
    hidden?: boolean
    focusable?: boolean
  },
  target: TraceNodeTarget,
) {
  return (
    node.id === target.id &&
    !node.hidden &&
    node.focusable !== false &&
    (!target.type || node.data.label === target.type) &&
    (!target.name ||
      target.name === target.id ||
      target.name === node.data.name ||
      target.name === node.data.label)
  )
}

/** Only mounted by the editor, never by read-only session or shared views. */
export const TraceCanvasContext = createContext<{
  canvasId?: string
  canLocate: (target: TraceNodeTarget) => boolean
  locate: (target: TraceNodeTarget) => boolean
} | null>(null)

export function TraceNodeLocator({
  canvasId,
  target,
  compact = false,
}: {
  canvasId?: string
  target?: TraceNodeTarget
  /** The icon alone, for a list where every row has one. */
  compact?: boolean
}) {
  const { t } = useTranslation()
  const canvas = useContext(TraceCanvasContext)
  const [missing, setMissing] = useState(false)
  if (!canvas || !canvasId || canvas.canvasId !== canvasId || !target)
    return null
  if (missing || !canvas.canLocate(target)) {
    return (
      <output className="text-xs text-fg-muted">
        {t('agent.traceWorkbench.diagnostic.missing')}
      </output>
    )
  }
  const label = t('agent.traceWorkbench.diagnostic.locate')
  return (
    <Button
      type="button"
      size={compact ? 'icon-sm' : 'sm'}
      variant={compact ? 'ghost' : 'outline'}
      className={
        compact
          ? 'shrink-0 text-fg-muted hover:text-fg'
          : 'max-w-full text-xs text-fg'
      }
      aria-label={compact ? label : undefined}
      title={compact ? label : undefined}
      onClick={() => {
        if (!canvas.locate(target)) setMissing(true)
      }}
    >
      <LocateFixed aria-hidden />
      {!compact && label}
    </Button>
  )
}
