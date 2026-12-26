import { useTranslation } from 'react-i18next'
import { ArrowLeft } from 'lucide-react'
import { ContextPanel } from '@/components/patterns/context-panel'
import { Button } from '@/components/ui/button'
import type { KnowledgeGraph } from '@/types/api'
import type { GraphIndex } from '../graph-index'
import { relationName, typeName } from '../graph-text'
import type { GraphSelection } from '../types'
import { EdgeDetail } from './edge-detail'
import type { TypeLook } from './graph-node-colors'
import { NodeDetail } from './node-detail'
import { TypeGlyph } from './type-glyph'

export interface DetailProps {
  id: string
  data: KnowledgeGraph
  index: GraphIndex
  looks: ReadonlyMap<string, TypeLook>
  knowledgeBaseId: string
  onOpenEntity: (id: string) => void
  onOpenRelation: (id: string) => void
}

interface GraphSidePanelProps extends Omit<DetailProps, 'id'> {
  /** For moving the focus here once something was chosen elsewhere. */
  panelId: string
  selection: GraphSelection
  onBack: (() => void) | undefined
  onClose: () => void
}

/**
 * What the graph knows about the selected entity or relation. It stays inside
 * the graph (rather than the page Inspector) so it remains visible in full
 * screen, and the canvas keeps its size.
 */
export function GraphSidePanel({
  panelId,
  selection,
  onBack,
  onClose,
  ...detail
}: GraphSidePanelProps) {
  const { t } = useTranslation()
  const { index, looks } = detail
  const { type, id } = selection
  const node = type === 'node' ? index.nodes.get(id) : undefined
  const edge = type === 'edge' ? index.edges.get(id) : undefined

  return (
    <div className="kg-panel kg-detail">
      <ContextPanel
        id={panelId}
        tabIndex={-1}
        width="full"
        className="border-l-0 focus-ring-inset"
        headerClassName="py-space-sm pr-space-sm"
        title={
          node ? (
            <span className="flex min-h-[var(--control-height-sm)] items-center gap-space-sm">
              <TypeGlyph look={looks.get(node.type)} />
              <span className="min-w-0 break-words">{node.label}</span>
            </span>
          ) : (
            <span className="flex min-h-[var(--control-height-sm)] items-center break-words">
              {(edge && relationName(edge)) ||
                t('knowledge.graph.panel.relation')}
            </span>
          )
        }
        description={
          node
            ? typeName(node.type) || t('knowledge.graph.legend.untyped')
            : t('knowledge.graph.panel.relation')
        }
        actions={
          onBack && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onBack}
              aria-label={t('knowledge.graph.panel.back')}
              title={t('knowledge.graph.panel.back')}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
          )
        }
        onClose={onClose}
        closeLabel={t('knowledge.graph.panel.close')}
      >
        {/* A new subject starts at the top, with nothing unfolded. */}
        {type === 'node' ? (
          <NodeDetail key={id} id={id} {...detail} />
        ) : (
          <EdgeDetail key={id} id={id} {...detail} />
        )}
      </ContextPanel>
    </div>
  )
}
