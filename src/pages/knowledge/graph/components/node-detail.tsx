import { useTranslation } from 'react-i18next'
import { isDirected } from '../graph-text'
import type { DetailProps } from './graph-side-panel'
import { Descriptions } from './descriptions'
import { DetailSection } from './detail-section'
import { RawData } from './raw-data'
import { RelationList } from './relation-list'
import { SourceDocuments } from './source-documents'

export function NodeDetail({
  id,
  data,
  index,
  looks,
  knowledgeBaseId,
  onOpenEntity,
  onOpenRelation,
}: DetailProps) {
  const { t } = useTranslation()
  const node = index.nodes.get(id)
  if (!node) return null
  const relations = index.relations.get(id) ?? []

  return (
    <div className="flex flex-col gap-space-lg">
      <Descriptions properties={node.properties} />
      <DetailSection
        title={t('knowledge.graph.panel.relations')}
        count={relations.length}
      >
        {relations.length ? (
          <RelationList
            entityId={id}
            relations={relations}
            directed={isDirected(data)}
            index={index}
            looks={looks}
            onOpenEntity={onOpenEntity}
            onOpenRelation={onOpenRelation}
          />
        ) : (
          <p className="text-sm text-fg-subtle">
            {index.partial
              ? t('knowledge.graph.panel.noShownRelations')
              : t('knowledge.graph.panel.noRelations')}
          </p>
        )}
      </DetailSection>
      <SourceDocuments
        knowledgeBaseId={knowledgeBaseId}
        properties={node.properties}
      />
      <RawData properties={node.properties} />
    </div>
  )
}
