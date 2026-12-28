import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Info, Network } from 'lucide-react'
import {
  InlineStats,
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  useFetchKnowledgeGraph,
  useKnowledgeBaseId,
} from '@/hooks/use-knowledge-request'
import { datasetGraphPath } from '../compilation/paths'
import { KnowledgeSectionTemplate } from '../components/knowledge-section-template'
import { GraphExplorer } from './components/graph-explorer'
import { isPartial } from './graph-index'

/** Shows what GraphRAG left behind. New graphs are read on the compilation page. */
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
        <>
          <Alert
            variant="info"
            className="flex shrink-0 items-start gap-space-sm rounded-none border-x-0 border-t-0 px-space-md text-sm"
          >
            <Info
              className="mt-space-2xs size-icon-sm shrink-0"
              aria-hidden="true"
            />
            <p className="min-w-0 flex-1 text-fg">
              {t('knowledge.graph.legacyNote')}{' '}
              <Link
                to={datasetGraphPath(knowledgeBaseId)}
                className="font-medium text-accent-fg underline-offset-4 hover:underline"
              >
                {t('knowledge.graph.openStructure')}
              </Link>
            </p>
          </Alert>
          <GraphExplorer
            key={knowledgeBaseId}
            data={data}
            knowledgeBaseId={knowledgeBaseId}
          />
        </>
      ) : (
        <PageEmptyState
          title={t('knowledge.graph.emptyTitle')}
          description={t('knowledge.graph.emptyDescription')}
          icon={<Network className="size-icon-lg" />}
          action={
            <Button asChild variant="outline">
              <Link to={datasetGraphPath(knowledgeBaseId)}>
                {t('knowledge.graph.openStructure')}
              </Link>
            </Button>
          }
        />
      )}
    </KnowledgeSectionTemplate>
  )
}

export const KnowledgeGraphPage = memo(KnowledgeGraphPageComponent)
