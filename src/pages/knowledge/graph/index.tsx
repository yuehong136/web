import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Network } from 'lucide-react'
import {
  InlineStats,
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import {
  useFetchKnowledgeGraph,
  useKnowledgeBaseId,
} from '@/hooks/use-knowledge-request'
import { KnowledgeSectionTemplate } from '../components/knowledge-section-template'
import { GraphExplorer } from './components/graph-explorer'
import { isPartial } from './graph-index'

function KnowledgeGraphPageComponent() {
  const { t } = useTranslation()
  const knowledgeBaseId = useKnowledgeBaseId()
  const { data, isLoading, isError, refetch } = useFetchKnowledgeGraph()
  const partial = !!data && isPartial(data)

  return (
    <KnowledgeSectionTemplate
      title={t('knowledge.nav.graph')}
      subline={
        data?.nodes.length ? (
          <InlineStats
            aria-label={t('knowledge.graph.stats.label')}
            items={[
              {
                key: 'nodes',
                label: partial
                  ? t('knowledge.graph.stats.shownNodesLabel')
                  : t('knowledge.graph.stats.nodesLabel'),
                value: data.nodes.length.toLocaleString(),
              },
              {
                key: 'edges',
                label: partial
                  ? t('knowledge.graph.stats.shownEdgesLabel')
                  : t('knowledge.graph.stats.edgesLabel'),
                value: data.edges.length.toLocaleString(),
              },
            ]}
          />
        ) : null
      }
      state={isLoading ? 'loading' : isError && !data ? 'error' : 'content'}
      loadingState={<PageLoadingState title={t('knowledge.graph.loading')} />}
      errorState={
        <PageErrorState
          title={t('knowledge.graph.errorTitle')}
          retryLabel={t('knowledge.common.retry')}
          onRetry={() => refetch()}
        />
      }
      bodyScroll="none"
    >
      {data?.nodes.length ? (
        <GraphExplorer
          key={knowledgeBaseId}
          data={data}
          knowledgeBaseId={knowledgeBaseId}
        />
      ) : (
        <PageEmptyState
          title={t('knowledge.graph.emptyTitle')}
          description={t('knowledge.graph.emptyDescription')}
          icon={<Network className="size-icon-lg" />}
        />
      )}
    </KnowledgeSectionTemplate>
  )
}

export const KnowledgeGraphPage = memo(KnowledgeGraphPageComponent)
