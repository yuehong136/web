import { useEffect, useRef, useState } from 'react'
import { FileText, Minus, Plus, ZoomIn, ZoomOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { mindMapRows } from './mind-map-data'
import type { indexGraph } from './representation-data'

interface MindMapProps {
  tree: ReturnType<typeof indexGraph>
  selected: string
  select: (key: string) => void
}

export function MindMap({
  tree: { entries, order, children, parents },
  selected,
  select,
}: MindMapProps) {
  const { t } = useTranslation()
  const [scale, zoom] = useState(100)
  const [folded, fold] = useState(new Set<string>())
  const active = useRef<HTMLDivElement>(null)
  const drag = useRef({ x: 0, y: 0 })

  // A search result can be inside several folded branches. Reveal the path
  // while it is selected, preserving other collapsed branches.
  const ancestors = new Set<string>()
  for (let key = parents.get(selected); key; key = parents.get(key))
    ancestors.add(key)
  const hidden = new Set([...folded].filter((key) => !ancestors.has(key)))
  const rows = mindMapRows(order, children, hidden)
  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [selected, scale])

  return (
    <div className="min-w-0 overflow-hidden rounded-radius-md border border-line bg-sunken">
      <div className="flex items-center justify-between gap-space-xs border-b border-line-subtle bg-surface px-space-sm py-space-2xs">
        <strong className="text-sm font-medium">
          {t('knowledge.compilation.mindMap')}
        </strong>
        <div className="flex items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('knowledge.graph.controls.zoomOut')}
            disabled={scale <= 50}
            onClick={() => zoom(scale - 25)}
          >
            <ZoomOut aria-hidden className="size-icon-sm" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-14 tabular-nums"
            aria-label={t('common.reset')}
            onClick={() => zoom(100)}
          >
            {scale}%
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('knowledge.graph.controls.zoomIn')}
            disabled={scale >= 200}
            onClick={() => zoom(scale + 25)}
          >
            <ZoomIn aria-hidden className="size-icon-sm" />
          </Button>
        </div>
      </div>
      <section
        aria-label={t('knowledge.compilation.mindMap')}
        className="max-h-96 min-h-40 cursor-grab overflow-auto overscroll-contain focus-ring active:cursor-grabbing"
        onPointerDown={(event) => {
          if (
            event.pointerType !== 'mouse' ||
            event.button !== 0 ||
            (event.target as Element).closest('button')
          )
            return
          const panel = event.currentTarget
          drag.current = {
            x: event.clientX + panel.scrollLeft,
            y: event.clientY + panel.scrollTop,
          }
          panel.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const panel = event.currentTarget
          if (!panel.hasPointerCapture(event.pointerId)) return
          panel.scrollLeft = drag.current.x - event.clientX
          panel.scrollTop = drag.current.y - event.clientY
        }}
      >
        <div
          className="mx-auto grid min-h-40 w-max auto-cols-max p-space-base select-none"
          style={{ zoom: scale / 100 }}
        >
          {rows.map(({ key, depth, start, end, expanded }) => {
            const node = entries.get(key)!
            const siblings = children.get(parents.get(key) ?? '')
            const current = selected === key
            const Toggle = expanded ? Minus : Plus
            return (
              <div
                key={key}
                className={cn(
                  'relative flex items-center py-space-xs',
                  siblings &&
                    'before:absolute before:inset-y-0 before:left-0 before:border-l before:border-line',
                  siblings?.[0] === key && 'before:top-1/2',
                  siblings?.at(-1) === key && 'before:bottom-1/2',
                )}
                style={{ gridColumn: depth + 1, gridRow: start + ' / ' + end }}
              >
                {siblings && (
                  <span aria-hidden className="w-4 border-t border-line" />
                )}
                <div
                  ref={current ? active : undefined}
                  className={cn(
                    'flex max-w-48 items-center rounded-radius-md border border-line bg-raised text-sm',
                    !depth &&
                      'border-accent-solid/30 bg-accent-soft font-medium text-accent-fg',
                    current && 'border-line-focus ring-1 ring-line-focus',
                  )}
                >
                  {node.source_chunk_ids?.length ? (
                    <button
                      type="button"
                      aria-pressed={current}
                      onClick={() => select(key)}
                      className="flex min-h-9 min-w-0 cursor-pointer items-center gap-space-xs rounded-radius-md px-space-sm py-space-xs text-left wrap-anywhere focus-ring hover:bg-fill-hover"
                    >
                      <FileText
                        aria-hidden
                        className="size-icon-sm shrink-0 text-accent-fg"
                      />
                      {node.name}
                    </button>
                  ) : (
                    <span className="min-w-0 px-space-sm py-space-xs wrap-anywhere">
                      {node.name}
                    </span>
                  )}
                  {expanded !== undefined && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-expanded={expanded}
                      aria-label={t(
                        expanded
                          ? 'knowledge.compilation.collapseBranch'
                          : 'knowledge.compilation.expandBranch',
                        { name: node.name },
                      )}
                      onClick={() => {
                        const next = new Set(folded)
                        if (expanded) next.add(key)
                        else next.delete(key)
                        if (ancestors.has(key)) select('')
                        fold(next)
                      }}
                    >
                      <Toggle aria-hidden className="size-icon-sm" />
                    </Button>
                  )}
                </div>
                {expanded && (
                  <span
                    aria-hidden
                    className="min-w-4 flex-1 border-t border-line"
                  />
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
