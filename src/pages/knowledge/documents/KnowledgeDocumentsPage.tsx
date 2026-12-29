import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Tag, WandSparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DataTable,
  PageErrorState,
  PageLoadingState,
  Pager,
} from '@/components/patterns'
import { RefreshBar } from '@/components/page-templates/collection-template'
import { useAbilities } from '@/hooks/use-abilities'
import { useFetchKnowledgeDetail } from '@/hooks/use-knowledge-request'
import { useScrollMemory } from '@/hooks/use-scroll-memory'
import { useSpinDelay } from '@/hooks/use-spin-delay'
import { cn } from '@/lib/utils'
import type { Document } from '@/types/api'
import { KnowledgeSectionTemplate } from '../components/knowledge-section-template'
import { SectionFooter } from '../components/section-footer'
import { PageDropOverlay } from '../uploads/page-drop-overlay'
import { useHasUploads } from '../uploads/upload-dock-host'
import { BulkActionToolbar } from './bulk-action-toolbar'
import { DocumentCreateMenu } from './components/document-create-menu'
import { DocumentDropHint } from './components/document-drop-hint'
import { DocumentEmptyState } from './components/document-empty-state'
import { DocumentFilterBar } from './components/document-filter-bar'
import { useDocumentInspectorPanel } from './components/document-inspector'
import { DocumentPageModals } from './components/document-page-modals'
import { PAGE_SIZE_OPTIONS } from './constants'
import {
  DocumentActionCell,
  type DocumentRowHandlers,
} from './document-action-cell'
import { useDocumentTableColumns } from './document-table-columns'
import { GenerateButton, GenerateSheet, GenerateTaskDock } from './generate'
import { useGenerateState } from './generate/hooks'
import {
  useDocumentActions,
  useDocumentListState,
  useDocumentPageModals,
} from './hooks/index'
import { useDocumentInspector } from './hooks/use-document-inspector'
import { useDocumentUpload } from './hooks/use-document-upload'
import { preloadDocumentSettings } from './load'
import './documents.css'

export function KnowledgeDocumentsPage() {
  const { id } = useParams<{ id: string }>()
  return <DocumentsPage key={id} />
}

function DocumentsPage() {
  const { t } = useTranslation()
  const { id: kbId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { knowledgeBase: currentKnowledgeBase } = useFetchKnowledgeDetail(kbId)
  const listState = useDocumentListState()
  const actions = useDocumentActions(
    (deletedIds) => {
      if (deletedIds) listState.removeSelectedDocs(deletedIds)
      else listState.clearSelection()
      listState.refetch()
    },
    kbId,
    listState.removeSelectedDocs,
  )
  const inspector = useDocumentInspector(kbId ?? '', listState.documents)
  const { handleToggleStatus } = actions
  const { updateDocument } = inspector
  const toggleStatus = useCallback(
    async (doc: Document) => {
      if (await handleToggleStatus(doc))
        updateDocument(doc.id, { status: doc.status === '1' ? '0' : '1' })
    },
    [handleToggleStatus, updateDocument],
  )
  const generate = useGenerateState(kbId || '')
  const pageModals = useDocumentPageModals({
    datasetId: kbId ?? '',
    currentKnowledgeBase,
    listState,
    actions,
    onDeleted: inspector.closeIfShowing,
  })
  const openMetadata = () => pageModals.setMetadataModalOpen(true)
  const tasks = {
    kbId: kbId ?? '',
    disabled: (currentKnowledgeBase?.chunk_num ?? 0) <= 0,
    graphStatus: generate.graph.status,
    raptorStatus: generate.raptor.status,
    graphTrace: generate.graph.traceData,
    raptorTrace: generate.raptor.traceData,
    isActionPending: generate.isActionPending,
    onRun: generate.handleRun,
    onPause: generate.handlePause,
    onDelete: generate.handleDeleteRequest,
  }
  const [generating, setGenerating] = useState<{
    open: boolean
    opener: HTMLElement | null
  }>({ open: false, opener: null })
  const { canDownloadInTenant } = useAbilities()
  const canDownload = canDownloadInTenant(currentKnowledgeBase?.tenant_id)
  const upload = useDocumentUpload(
    kbId,
    currentKnowledgeBase,
    pageModals.setUploadModalOpen,
  )
  const hasUploads = useHasUploads(kbId)
  const chunksHref = useCallback(
    (doc: Document) => `/knowledge/${kbId}/documents/${doc.id}/chunks`,
    [kbId],
  )

  const handlers = useMemo<DocumentRowHandlers>(
    () => ({
      onOpenDetails: inspector.openDocument,
      onViewChunks: (doc: Document) => navigate(chunksHref(doc)),
      onStartParse: pageModals.handleStartParse,
      onStopParse: (doc: Document) => actions.handleStopParse([doc.id]),
      onRename: pageModals.openRenameModal,
      onDownload: actions.handleDownload,
      onDelete: pageModals.requestDelete,
      onEditMetadata: pageModals.handleShowDocumentMetadata,
      onChangeChunkMethod: pageModals.handleShowChunkMethodModal,
    }),
    [actions, chunksHref, inspector.openDocument, navigate, pageModals],
  )
  const columns = useDocumentTableColumns({
    chunksHref,
    onToggleStatus: toggleStatus,
    pendingStatuses: actions.pendingStatuses,
    onShowChunkMethodModal: pageModals.handleShowChunkMethodModal,
    onRetryParse: pageModals.handleStartParse,
    onShowParseLog: inspector.openDocument,
  })
  const inspectorPanel = useDocumentInspectorPanel({
    kbId,
    document: inspector.document,
    open: inspector.open,
    onClose: inspector.close,
    canDownload,
    onToggleStatus: toggleStatus,
    pendingStatuses: actions.pendingStatuses,
    handlers,
  })

  const { documents, isStale } = listState
  const selectedIds = useMemo(
    () => listState.selectedDocuments.map((doc) => doc.id),
    [listState.selectedDocuments],
  )
  const state = listState.isLoading
    ? 'loading'
    : listState.isError
      ? 'error'
      : 'content'
  const empty = documents.length === 0
  // An answer that is nearly there shows no progress line.
  const slow = useSpinDelay(isStale, { delay: 150, minDuration: 300 })
  const { ref: bodyRef, onScroll } = useScrollMemory<HTMLDivElement>(
    state === 'content' && !empty && !isStale,
  )

  return (
    <>
      <KnowledgeSectionTemplate
        title={t('knowledge.documents.title')}
        count={state === 'content' ? listState.total : undefined}
        countLabel={t('knowledge.documents.totalDocuments', {
          count: listState.total,
        })}
        actions={[
          {
            key: 'generate',
            label: t('knowledge.documents.generate.button'),
            icon: <WandSparkles aria-hidden="true" />,
            disabled: tasks.disabled,
            hint: t(
              tasks.disabled
                ? 'knowledge.documents.generate.disabledTooltip'
                : 'knowledge.documents.generate.tooltip',
            ),
            onSelect: (opener) => setGenerating({ open: true, opener }),
            control: <GenerateButton {...tasks} />,
          },
          {
            key: 'metadata',
            label: t('knowledge.documents.manageMetadata'),
            icon: <Tag aria-hidden="true" />,
            onSelect: openMetadata,
            control: (
              <Button
                variant="ghost"
                className="max-lg:size-8 max-lg:p-0"
                aria-label={t('knowledge.documents.manageMetadata')}
                title={t('knowledge.documents.manageMetadata')}
                onPointerEnter={preloadDocumentSettings}
                onFocus={preloadDocumentSettings}
                onClick={openMetadata}
              >
                <Tag className="size-icon-sm" aria-hidden="true" />
                <span className="hidden lg:inline">
                  {t('knowledge.documents.manageMetadata')}
                </span>
              </Button>
            ),
          },
          {
            key: 'create',
            label: t('documentCreate.menu'),
            primary: true,
            control: (
              <DocumentCreateMenu
                dataset={
                  currentKnowledgeBase && currentKnowledgeBase.id === kbId
                    ? currentKnowledgeBase
                    : undefined
                }
                onOpenUpload={upload.openUpload}
                onOpenCreate={pageModals.setCreateMode}
              />
            ),
          },
        ]}
        toolbar={<DocumentFilterBar listState={listState} />}
        state={state}
        loadingState={
          <PageLoadingState
            title={t('knowledge.documents.loadingTitle')}
            description={t('knowledge.common.preparing')}
          />
        }
        errorState={
          <PageErrorState
            title={t('knowledge.documents.errorTitle')}
            description={t('knowledge.documents.errorDescription')}
            retryLabel={t('knowledge.common.retry')}
            onRetry={listState.refetch}
          />
        }
        inspector={inspectorPanel}
        bodyScroll="none"
      >
        <GenerateTaskDock {...tasks} />
        <GenerateSheet
          {...tasks}
          {...generating}
          onOpenChange={(open) => setGenerating((now) => ({ ...now, open }))}
        />
        {/* The previous rows stay readable while the next ones are fetched. */}
        {slow ? <RefreshBar /> : null}
        {empty ? (
          <div
            className="document-rows scroll-area flex min-h-0 flex-1 overflow-y-auto"
            data-stale={isStale || undefined}
          >
            <DocumentEmptyState
              filtered={listState.settledFiltered}
              onClearFilters={listState.clearAllFilters}
              onOpenUpload={upload.openUpload}
              onOpenCreate={pageModals.setCreateMode}
              onLinkDataSource={() => navigate(`/knowledge/${kbId}/settings`)}
            />
          </div>
        ) : (
          <>
            <DocumentDropHint onUpload={upload.openUpload} />
            <div
              ref={bodyRef}
              onScroll={onScroll}
              data-scroll-root="documents-body"
              className={cn(
                'scroll-area min-h-0 flex-1 overflow-y-auto',
                (selectedIds.length > 0 || hasUploads) &&
                  'pb-[calc(var(--control-height)+var(--space-xl))]',
              )}
            >
              <div
                className="document-rows"
                data-stale={isStale || undefined}
                aria-busy={isStale || undefined}
                inert={isStale}
              >
                <DataTable<Document>
                  label={t('knowledge.documents.title')}
                  columns={columns}
                  rows={documents}
                  getRowId={(doc) => doc.id}
                  selection={{
                    selectedIds,
                    onSelectedIdsChange: listState.setSelectedDocs,
                    range: true,
                    rowLabel: (doc) =>
                      t('knowledge.documents.selectDocument', {
                        name: doc.name,
                      }),
                    allLabel: t('knowledge.documents.selectAll'),
                  }}
                  rowActions={(doc) => (
                    <DocumentActionCell
                      document={doc}
                      canDownload={canDownload}
                      handlers={handlers}
                    />
                  )}
                  onRowClick={inspector.openDocument}
                  activeRowId={inspector.document?.id}
                />
              </div>
            </div>
            <SectionFooter>
              <Pager
                page={listState.page}
                pageSize={listState.pageSize}
                total={listState.total}
                onPageChange={listState.setPage}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageSizeChange={listState.setPageSize}
              />
            </SectionFooter>
          </>
        )}
        <BulkActionToolbar
          selectedCount={selectedIds.length}
          onEnable={() => actions.handleBulkEnable(selectedIds)}
          onDisable={() => actions.handleBulkDisable(selectedIds)}
          onStartParse={pageModals.handleBatchStartParse}
          onStopParse={() => actions.handleStopParse(selectedIds)}
          onDelete={pageModals.handleBulkDelete}
          onClearSelection={listState.clearSelection}
          isLoading={
            actions.isRunning ||
            selectedIds.some((id) => actions.pendingStatuses.has(id))
          }
        />
        <PageDropOverlay
          count={upload.dragged}
          target={currentKnowledgeBase?.name}
        />
      </KnowledgeSectionTemplate>

      <DocumentPageModals
        kbId={kbId}
        currentKnowledgeBase={currentKnowledgeBase}
        listState={listState}
        pageModals={pageModals}
        upload={upload}
        generate={generate}
        navigate={navigate}
        isRenaming={actions.isRenaming}
        isDeleting={actions.isDeleting}
      />
    </>
  )
}
