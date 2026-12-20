import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'

import { useDocumentSource } from './search-workbench/hooks/use-document-source'
import type { RetrievalDocOption } from './search-workbench/types'
import { KnowledgeSectionTemplate } from './components/knowledge-section-template'
import { useMetadataFieldKeys } from '@/hooks/use-metadata'
import { metadataConfigToFields } from '@/lib/metadata-config'
import { useFetchKnowledgeDetail } from '@/hooks/use-knowledge-request'

import {
  ConfigPanelSheet,
  ResultPanel,
  SearchPanel,
  createActiveMetaDataFilter,
  useConfigPanelUi,
  useFetchRerankLLMs,
  useResultPreview,
  useResultPreviewPanel,
  useSearchExecution,
  useSearchModeOptions,
  useSearchParamsState,
  type SearchConfigState,
} from './search-workbench'

function KnowledgeSearchWorkbench({
  id,
  initialDocument,
}: {
  id?: string
  initialDocument?: RetrievalDocOption
}) {
  const { t } = useTranslation()
  const metadataKeysQuery = useMetadataFieldKeys(id)
  const { knowledgeBase: currentKnowledgeBase } = useFetchKnowledgeDetail(id)

  const textOnly = currentKnowledgeBase?.text_only === true
  const params = useSearchParamsState(textOnly)
  const execution = useSearchExecution({
    kbId: id,
    initialDocument,
    searchParams: params.searchParams,
    searchMode: params.searchMode,
    selectedLanguages: params.selectedLanguages,
    activeMetaDataFilter: params.activeMetaDataFilter,
  })
  const preview = useResultPreview()
  const configPanel = useConfigPanelUi()
  const rerankQuery = useFetchRerankLLMs()
  const searchModeOptions = useSearchModeOptions()

  const metadataFields = React.useMemo(
    () => [
      ...new Set(
        [
          ...(metadataKeysQuery.data ?? []),
          ...metadataConfigToFields(
            currentKnowledgeBase?.parser_config?.metadata,
          ).map((field) => field.key),
          ...metadataConfigToFields(
            currentKnowledgeBase?.parser_config?.built_in_metadata,
          ).map((field) => field.key),
          ...(currentKnowledgeBase?.metadata_settings ?? []).map(
            (field) => field.key,
          ),
        ].filter((key): key is string => Boolean(key)),
      ),
    ],
    [currentKnowledgeBase, metadataKeysQuery.data],
  )

  const searchModeLabel =
    searchModeOptions.find((option) => option.value === params.searchMode.type)
      ?.label || t('knowledge.search.config.fallbackMode')
  const createConfigSnapshot = React.useCallback(
    (): SearchConfigState => ({
      searchParams: { ...params.searchParams },
      searchMode: { ...params.searchMode },
      pageSize: execution.pageSize,
      selectedLanguages: [...params.selectedLanguages],
      metadataMode: params.metadataMode,
      metadataCondition: {
        ...params.metadataCondition,
        conditions: [...(params.metadataCondition.conditions || [])],
      },
      metadataSemiAutoFields: params.metadataSemiAutoFields.map((field) => ({
        ...field,
      })),
      activeMetaDataFilter: params.activeMetaDataFilter,
    }),
    [
      execution.pageSize,
      params.activeMetaDataFilter,
      params.metadataCondition,
      params.metadataMode,
      params.metadataSemiAutoFields,
      params.searchMode,
      params.searchParams,
      params.selectedLanguages,
    ],
  )

  const openConfigPanel = React.useCallback(() => {
    configPanel.openPanel()
  }, [configPanel])

  const closeConfigPanel = React.useCallback(() => {
    configPanel.closePanel()
  }, [configPanel])

  const rerankErrorText = rerankQuery.error
    ? t('knowledge.search.rerank.loadError')
    : undefined

  const handleApplyConfig = React.useCallback(
    (nextConfig: SearchConfigState) => {
      const activeMetaDataFilter = createActiveMetaDataFilter(nextConfig)

      params.setSearchMode(nextConfig.searchMode)
      params.setSearchParams(nextConfig.searchParams)
      params.setSelectedLanguages(nextConfig.selectedLanguages)
      params.setMetadataMode(nextConfig.metadataMode)
      params.setMetadataCondition(nextConfig.metadataCondition)
      params.setMetadataSemiAutoFields(nextConfig.metadataSemiAutoFields)
      execution.commitConfigPageSize(nextConfig.pageSize)
      configPanel.closePanel()

      if (execution.requestScope) {
        void execution.runSearch({
          question: execution.requestScope.question,
          pageSize: nextConfig.pageSize,
          config: {
            searchParams: nextConfig.searchParams,
            searchMode: nextConfig.searchMode,
            selectedLanguages: nextConfig.selectedLanguages,
            activeMetaDataFilter,
          },
        })
      }
    },
    [configPanel, execution, params],
  )

  const configSnapshot = createConfigSnapshot()
  const previewPanel = useResultPreviewPanel({
    kbId: id,
    result:
      preview.selectedResult &&
      execution.results.includes(preview.selectedResult)
        ? preview.selectedResult
        : null,
    highlightEnabled: params.searchParams.highlight,
    isMarkdownPreview: preview.isMarkdownPreview,
    onTogglePreview: preview.togglePreview,
    onClose: preview.closePreview,
  })

  return (
    <KnowledgeSectionTemplate
      title={t('knowledge.nav.search')}
      inspector={previewPanel}
      bodyScroll="none"
    >
      <div className="scroll-area @container/retrieval min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-[92rem] min-w-0 flex-col @4xl/retrieval:h-full @4xl/retrieval:flex-row">
          <SearchPanel
            query={execution.query}
            submittedQuery={execution.requestScope?.question}
            documentNames={execution.selectedDocIds.map(
              (id) =>
                execution.docOptions.find((doc) => doc.doc_id === id)
                  ?.doc_name ?? id,
            )}
            onClearDocuments={execution.handleClearDocFilter}
            isSearching={execution.isSearching}
            searchModeLabel={searchModeLabel}
            activeConfigBadges={params.activeConfigBadges}
            onQueryChange={execution.setQuery}
            onSearch={execution.handleSearchSubmit}
            onOpenConfig={openConfigPanel}
          />
          <ResultPanel
            kbId={id}
            hasSearched={execution.hasSearched}
            searchError={execution.searchError}
            requestScope={execution.requestScope}
            docOptions={execution.docOptions}
            onRetry={execution.retrySearch}
            onOpenConfig={openConfigPanel}
            isSearching={execution.isSearching}
            results={execution.results}
            totalResults={execution.totalResults}
            docAggs={execution.docAggs}
            selectedDocIds={execution.selectedDocIds}
            showDocFilter={execution.showDocFilter}
            highlight={params.searchParams.highlight}
            pageSize={execution.pageSize}
            onToggleDocFilter={execution.toggleDocFilter}
            onDocFilter={execution.handleDocFilter}
            onClearDocFilter={execution.handleClearDocFilter}
            onSelectAllDocs={execution.handleSelectAllDocs}
            onOpenResultPreview={(result) => {
              closeConfigPanel()
              preview.openPreview(result)
            }}
            onPageSizeChange={execution.handlePageSizeChange}
          />
        </div>
      </div>
      <ConfigPanelSheet
        key={String(textOnly)}
        textOnly={textOnly}
        open={configPanel.open}
        onClose={closeConfigPanel}
        onApply={handleApplyConfig}
        initialConfig={configSnapshot}
        advancedOpen={configPanel.advancedOpen}
        onToggleAdvanced={configPanel.toggleAdvanced}
        rerankModels={rerankQuery.isError ? [] : (rerankQuery.data ?? [])}
        rerankLoading={rerankQuery.isLoading}
        rerankError={rerankErrorText}
        onRetryModels={rerankQuery.refetch}
        metadataFields={metadataFields}
        metadataFieldsLoading={metadataKeysQuery.isLoading}
        metadataFieldsError={Boolean(metadataKeysQuery.error)}
        onRetryMetadataFields={() => {
          void metadataKeysQuery.refetch()
        }}
      />
    </KnowledgeSectionTemplate>
  )
}

const KnowledgeSearchPage: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const source = useDocumentSource(id)
  return (
    <KnowledgeSearchWorkbench
      key={JSON.stringify([id, source?.doc_id])}
      id={id}
      initialDocument={source}
    />
  )
}

export { KnowledgeSearchPage }
