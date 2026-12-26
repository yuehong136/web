import { useTranslation } from 'react-i18next'
import { ArrowDown, Minus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { isDirected, keywordsOf, typeName } from '../graph-text'
import type { DetailProps } from './graph-side-panel'
import { Descriptions } from './descriptions'
import { RawData } from './raw-data'
import { SourceDocuments } from './source-documents'
import { TypeGlyph } from './type-glyph'

export function EdgeDetail({
  id,
  data,
  index,
  looks,
  knowledgeBaseId,
  onOpenEntity,
}: DetailProps) {
  const { t } = useTranslation()
  const edge = index.edges.get(id)
  if (!edge) return null
  const directed = isDirected(data)
  // Without a name of its own the keywords are the title of the panel.
  const keywords = edge.label
    ? keywordsOf(edge.properties).filter((keyword) => keyword !== edge.label)
    : []
  const Between = directed ? ArrowDown : Minus

  const end = (nodeId: string) => {
    const node = index.nodes.get(nodeId)
    return (
      node && (
        <button
          type="button"
          className="flex min-h-[var(--control-height)] w-full items-center gap-space-sm rounded-radius-md border border-line px-space-sm text-start text-sm font-medium text-fg focus-ring-inset hover:bg-fill-hover"
          onClick={() => onOpenEntity(node.id)}
        >
          <TypeGlyph look={looks.get(node.type)} />
          <span className="min-w-0 flex-1 truncate" title={node.label}>
            {node.label}
          </span>
          <span className="max-w-24 truncate text-xs font-normal text-fg-subtle">
            {typeName(node.type)}
          </span>
        </button>
      )
    )
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div>
        {end(edge.source)}
        <span className="flex items-center py-space-2xs pl-space-sm text-fg-subtle">
          <Between
            aria-hidden="true"
            className={directed ? 'size-icon-xs' : 'size-icon-xs rotate-90'}
          />
          <span className="sr-only">
            {directed
              ? t('knowledge.graph.panel.to')
              : t('knowledge.graph.panel.with')}
          </span>
        </span>
        {end(edge.target)}
      </div>
      {keywords.length > 0 && (
        <ul className="flex flex-wrap gap-space-xs">
          {keywords.map((keyword) => (
            <li key={keyword} className="max-w-full">
              <Badge className="whitespace-normal">{keyword}</Badge>
            </li>
          ))}
        </ul>
      )}
      <Descriptions properties={edge.properties} />
      <SourceDocuments
        knowledgeBaseId={knowledgeBaseId}
        properties={edge.properties}
      />
      <RawData properties={edge.properties} />
    </div>
  )
}
