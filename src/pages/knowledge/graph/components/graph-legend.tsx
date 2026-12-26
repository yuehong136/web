import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { EntityType } from '../graph-index'
import { typeName } from '../graph-text'
import type { TypeLook } from './graph-node-colors'
import { TypeGlyph } from './type-glyph'

interface GraphLegendProps {
  types: readonly EntityType[]
  looks: ReadonlyMap<string, TypeLook>
  hidden: ReadonlySet<string>
  onToggle: (type: string) => void
  onShowAll: () => void
  onHideAll: () => void
}

/** What the marks in the graph stand for, and which of them are drawn. */
export function GraphLegend({
  types,
  looks,
  hidden,
  onToggle,
  onShowAll,
  onHideAll,
}: GraphLegendProps) {
  const { t } = useTranslation()
  const listId = useId()
  const [open, setOpen] = useState(
    () => window.matchMedia('(min-width: 48rem)').matches,
  )
  return (
    <section
      className="kg-card kg-legend"
      data-open={open || undefined}
      aria-label={t('knowledge.graph.legend.title')}
    >
      <div className="flex shrink-0 items-center justify-between gap-space-sm p-space-2xs">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-xs"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen(!open)}
        >
          {hidden.size
            ? t('knowledge.graph.legend.someShown', {
                count: types.length - hidden.size,
                total: types.length,
              })
            : t('knowledge.graph.legend.count', { count: types.length })}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'transition-transform duration-(--motion-panel)',
              !open && 'rotate-180',
            )}
          />
        </Button>
        {open && types.length > 1 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs"
            onClick={hidden.size ? onShowAll : onHideAll}
          >
            {hidden.size
              ? t('knowledge.graph.legend.showAll')
              : t('knowledge.graph.legend.hideAll')}
          </Button>
        )}
      </div>
      {open && (
        <ul
          id={listId}
          className="min-h-0 overflow-y-auto overscroll-contain px-space-xs pb-space-xs"
        >
          {types.map(({ type, count }) => {
            const shown = !hidden.has(type)
            const name = typeName(type) || t('knowledge.graph.legend.untyped')
            return (
              <li key={type}>
                <button
                  type="button"
                  className="kg-type focus-ring-inset"
                  aria-pressed={shown}
                  aria-label={t('knowledge.graph.legend.item', {
                    type: name,
                    count,
                  })}
                  onClick={() => onToggle(type)}
                >
                  <TypeGlyph look={looks.get(type)} hollow={!shown} />
                  <span className="min-w-0 flex-1 truncate" title={name}>
                    {name}
                  </span>
                  {!shown && (
                    <EyeOff
                      aria-hidden="true"
                      className="size-icon-xs shrink-0 text-fg-subtle"
                    />
                  )}
                  <small className="text-xs text-fg-subtle tabular-nums">
                    {count.toLocaleString()}
                  </small>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
