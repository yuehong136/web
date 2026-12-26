import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, Info, Minus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { otherEnd, type GraphIndex } from '../graph-index'
import { descriptionsOf, relationName } from '../graph-text'
import type { GraphEdge } from '../types'
import type { TypeLook } from './graph-node-colors'
import { TypeGlyph } from './type-glyph'

interface RelationListProps {
  entityId: string
  relations: readonly GraphEdge[]
  directed: boolean
  index: GraphIndex
  looks: ReadonlyMap<string, TypeLook>
  onOpenEntity: (id: string) => void
  onOpenRelation: (id: string) => void
}

/** The relations of one entity, read from its side: a row leads on to the
 * entity at the other end, its button to the relation itself. */
export function RelationList({
  entityId,
  relations,
  directed,
  index,
  looks,
  onOpenEntity,
  onOpenRelation,
}: RelationListProps) {
  const { t } = useTranslation()
  return (
    <ul className="-mx-space-sm">
      {relations.map((edge) => {
        const other = index.nodes.get(otherEnd(edge, entityId))
        if (!other) return null
        const outgoing = edge.source === entityId
        const Direction = !directed ? Minus : outgoing ? ArrowRight : ArrowLeft
        const direction = !directed
          ? t('knowledge.graph.panel.with')
          : outgoing
            ? t('knowledge.graph.panel.to')
            : t('knowledge.graph.panel.from')
        const name = relationName(edge)
        const [description] = descriptionsOf(edge.properties)
        return (
          <li key={edge.id} className="kg-relation">
            <Direction
              aria-hidden="true"
              className="mt-space-xs size-icon-xs text-fg-subtle"
            />
            <div className="min-w-0">
              <button
                type="button"
                className="kg-relation-target flex max-w-full items-center gap-space-xs text-start text-sm font-medium text-fg outline-hidden"
                onClick={() => onOpenEntity(other.id)}
              >
                <span className="sr-only">{direction}</span>
                <TypeGlyph look={looks.get(other.type)} />
                <span className="truncate" title={other.label}>
                  {other.label}
                </span>
              </button>
              {name && (
                <p className="mt-space-2xs truncate text-xs text-fg-muted">
                  {name}
                </p>
              )}
              {description && description !== name && (
                <p className="mt-space-2xs line-clamp-2 text-xs leading-normal text-fg-subtle">
                  {description}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="relative -my-space-xs"
              aria-label={t('knowledge.graph.panel.openRelation', {
                name: other.label,
              })}
              title={t('knowledge.graph.panel.openRelation', {
                name: other.label,
              })}
              onClick={() => onOpenRelation(edge.id)}
            >
              <Info aria-hidden="true" />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
