import { ownerPage } from '@/utils/owner-filter'
import { AGENTS_PAGE_SIZE } from './agents-route-data'
import { useAuthStore } from '@/stores/auth'
import { AgentTagEditor } from './components/agent-tag-editor'
import { useConsumedSearchFlag } from '@/hooks/use-consumed-search-flag'
import { lazy, Suspense, useMemo, useState } from 'react'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CollectionTemplate } from '@/components/page-templates'
import {
  PageErrorState,
  CollectionSkeleton,
  Pager,
} from '@/components/patterns'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { toast } from '@/lib/toast'
import {
  buildAgentCanvasPath,
  buildInitialDsl,
  resolveCanvasCategory,
  resolveLocalizedText,
} from '@/lib/agent'
import {
  useDeleteAgent,
  useFetchAgentList,
  useFetchAgentTags,
  useSetAgent,
} from '@/hooks/use-agent-request'
import type { AgentCanvasType, AgentFlow } from '@/types/agent'
import { importDsl } from '@/pages/agent/utils/dsl-bridge'
import { ClipboardList, FileInput, LayoutTemplate, Plus } from 'lucide-react'
import {
  AgentCollection,
  AgentFilterBar,
  type AgentKindFilter,
  type AgentTimeFormat,
} from './components/agent-collection'
import { AgentEmptyState } from './components/agent-empty-state'
import { CreateAgentDialog } from './components/create-agent-dialog'
import { ImportAgentDialog } from './components/import-agent-dialog'
import { DuplicateAgentDialog } from './components/duplicate-agent-dialog'
import { RenameAgentDialog } from './components/rename-agent-dialog'
import { useExportAgent } from './hooks/use-export-agent'
import { useRenameAgent } from './hooks/use-rename-agent'
import { useCollectionView } from '@/stores/collection-view'

const DEFAULT_PAGE_SIZE = AGENTS_PAGE_SIZE
const PAGE_SIZES = [6, 12, 24, 48]

const RunHistoryNote = lazy(() =>
  import('./components/run-history-note').catch(() => ({
    default: () => null,
  })),
)

export default function AgentsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const currentUserId = useAuthStore((state) => state.user?.id)
  const [owners, setOwners] = useState<string[]>([])
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [flowToEditTags, setFlowToEditTags] = useState<AgentFlow | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [keyword, setKeyword] = useState('')
  const [canvasType, setCanvasType] = useState('')
  const [kind, setKind] = useState<AgentKindFilter>('all')
  const [timeFormat, setTimeFormat] = useState<AgentTimeFormat>('detailed')
  const [sortDesc, setSortDesc] = useState(true)
  const [createOpen, setCreateOpen] = useConsumedSearchFlag('create', '1')
  const [importOpen, setImportOpen] = useState(false)
  const [flowToDelete, setFlowToDelete] = useState<AgentFlow | null>(null)
  const [flowToCopy, setFlowToCopy] = useState<AgentFlow | null>(null)
  const [flowToRename, setFlowToRename] = useState<AgentFlow | null>(null)

  const listQuery = useFetchAgentList({
    // With owner_ids the agent endpoint returns the complete authorized list.
    page: owners.length ? 1 : page,
    page_size: pageSize,
    owner_ids: owners.length ? owners : undefined,
    keywords: keyword,
    tags: selectedTags,
    canvas_category: kind === 'all' ? undefined : resolveCanvasCategory(kind),
    canvas_type: canvasType.trim() || undefined,
  })
  const { data: tagCounts } = useFetchAgentTags()
  const setAgent = useSetAgent({
    showToast: false,
    errorFeedback: MutationErrorFeedback.Local,
  })
  const renameAgent = useRenameAgent()
  const exportAgent = useExportAgent()
  const deleteAgent = useDeleteAgent()

  const { rows: list, total } = useMemo(
    () => ownerPage(listQuery.agents, listQuery.total, owners, page, pageSize),
    [listQuery.agents, listQuery.total, owners, page, pageSize],
  )
  const sortedAgents = useMemo(() => {
    return [...list].sort((a, b) =>
      sortDesc
        ? (b.update_time || 0) - (a.update_time || 0)
        : (a.update_time || 0) - (b.update_time || 0),
    )
  }, [list, sortDesc])

  const handleCreate = async (payload: {
    title: string
    kind: AgentCanvasType
  }) => {
    const flow = await setAgent.setAgent({
      title: payload.title,
      canvas_type: payload.kind,
      canvas_category: resolveCanvasCategory(payload.kind),
      dsl: buildInitialDsl(payload.kind),
    })

    toast.success(t('agents.created'))
    navigate(buildAgentCanvasPath(flow.id, payload.kind))
  }

  const handleImport = async (payload: { title: string; file: File }) => {
    const { kind, dsl } = importDsl(JSON.parse(await payload.file.text()))

    const flow = await setAgent.setAgent({
      title: payload.title,
      canvas_type: kind,
      canvas_category: resolveCanvasCategory(kind),
      dsl,
    })

    toast.success(t('agents.imported'))
    navigate(buildAgentCanvasPath(flow.id, kind))
  }

  const handleDelete = () => {
    if (!flowToDelete || deleteAgent.isLoading) return
    const id = flowToDelete.id
    void deleteAgent
      .deleteAgent(id)
      .then(() =>
        setFlowToDelete((current) => (current?.id === id ? null : current)),
      )
      .catch(() => {
        // The mutation owner reports the failure; keep the selected asset for retry.
      })
  }

  const handleOpen = (flow: AgentFlow) => {
    navigate(buildAgentCanvasPath(flow.id, flow))
  }

  const handleViewLogs = (flow: AgentFlow) => {
    navigate(`/agents/log?canvas=${encodeURIComponent(flow.id)}`)
  }

  const handleRename = async (nextTitle: string) => {
    if (!flowToRename) {
      return
    }

    await renameAgent.rename(flowToRename, nextTitle)
    setFlowToRename(null)
  }

  const filtered = Boolean(
    owners.length ||
    keyword ||
    canvasType ||
    kind !== 'all' ||
    selectedTags.length,
  )
  const [viewMode, setViewMode] = useCollectionView(
    'agents',
    listQuery.isLoading && !sortedAgents.length ? undefined : total,
    filtered,
  )
  const pageState: 'content' | 'loading' | 'empty' | 'error' = listQuery.isError
    ? 'error'
    : (listQuery.isLoading || listQuery.isFetching) && !sortedAgents.length
      ? 'loading'
      : !sortedAgents.length
        ? 'empty'
        : 'content'
  // The empty state carries create, template and import; keep them once.
  const showCreateActions = pageState !== 'empty' || filtered
  const firstUse = !showCreateActions
  const resetFilters = () => {
    setOwners([])
    setKeyword('')
    setCanvasType('')
    setKind('all')
    setSelectedTags([])
    setPage(1)
  }

  return (
    <>
      <CollectionTemplate
        title={t('agents.center')}
        count={total}
        countLabel={t('agents.resultCount', { count: total })}
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/agents/log')}>
              <ClipboardList className="size-icon-sm" aria-hidden="true" />
              {t('agents.opsLogs')}
            </Button>
            {showCreateActions ? (
              <>
                <Button
                  variant="ghost"
                  onClick={() => navigate('/agent-templates')}
                >
                  <LayoutTemplate className="size-icon-sm" aria-hidden="true" />
                  {t('agents.templatesButton')}
                </Button>
                <Button variant="ghost" onClick={() => setImportOpen(true)}>
                  <FileInput className="size-icon-sm" aria-hidden="true" />
                  {t('agents.importJson')}
                </Button>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="size-icon-sm" aria-hidden="true" />
                  {t('agents.createAsset')}
                </Button>
              </>
            ) : null}
          </>
        }
        filterBar={
          firstUse ? undefined : (
            <AgentFilterBar
              owners={owners}
              onOwnersChange={(value) => {
                setPage(1)
                setOwners(value)
              }}
              keyword={keyword}
              onKeywordChange={(value) => {
                setPage(1)
                setKeyword(value)
              }}
              canvasType={canvasType}
              onCanvasTypeChange={(value) => {
                setPage(1)
                setCanvasType(value)
              }}
              kind={kind}
              onKindChange={(value) => {
                setPage(1)
                setKind(value)
              }}
              tags={selectedTags}
              tagCounts={tagCounts}
              onTagsChange={(value) => {
                setPage(1)
                setSelectedTags(value)
              }}
              onClearFilters={() => {
                setPage(1)
                setOwners([])
                setKind('all')
                setCanvasType('')
                setSelectedTags([])
              }}
              sortDescending={sortDesc}
              onSortDescendingChange={setSortDesc}
              timeFormat={timeFormat}
              onTimeFormatChange={setTimeFormat}
              view={viewMode}
              onViewChange={setViewMode}
            />
          )
        }
        state={pageState}
        refreshing={listQuery.isFetching && !listQuery.isLoading}
        loadingState={
          <CollectionSkeleton
            view={viewMode === 'list' ? 'list' : 'grid'}
            label={t('agents.loadingTitle')}
          />
        }
        errorState={
          <PageErrorState
            title={t('agents.loadFailedTitle')}
            description={t('agents.loadFailedDescription')}
            retryLabel={t('common.retry')}
            onRetry={() => {
              void listQuery.refetch()
            }}
          />
        }
        emptyState={
          <AgentEmptyState
            type={filtered ? 'search' : 'list'}
            onCreate={() => setCreateOpen(true)}
            onTemplate={() => navigate('/agent-templates')}
            onImport={() => setImportOpen(true)}
            onReset={resetFilters}
          />
        }
        footerNote={t('agents.sortPageScope')}
        footer={
          <Pager
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            pageSizeOptions={PAGE_SIZES}
            onPageSizeChange={(size) => {
              setPage(1)
              setPageSize(size)
            }}
          />
        }
      >
        <AgentCollection
          agents={sortedAgents}
          view={viewMode}
          timeFormat={timeFormat}
          currentUserId={currentUserId}
          onOpen={handleOpen}
          onDelete={setFlowToDelete}
          onExport={exportAgent}
          onRename={setFlowToRename}
          onDuplicate={setFlowToCopy}
          onEditTags={setFlowToEditTags}
          onViewLogs={handleViewLogs}
          onCreate={() => setCreateOpen(true)}
        />
      </CollectionTemplate>

      {flowToEditTags && (
        <AgentTagEditor
          key={flowToEditTags.id}
          agent={flowToEditTags}
          onClose={() => setFlowToEditTags(null)}
        />
      )}

      <CreateAgentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onConfirm={handleCreate}
      />

      <ImportAgentDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImport={handleImport}
      />

      {flowToCopy &&
        currentUserId &&
        (flowToCopy.user_id || flowToCopy.tenant_id) === currentUserId && (
          <DuplicateAgentDialog
            source={flowToCopy}
            ownerId={currentUserId}
            close={() => setFlowToCopy(null)}
          />
        )}
      <RenameAgentDialog
        flow={flowToRename}
        open={Boolean(flowToRename)}
        isLoading={renameAgent.isLoading}
        onOpenChange={(open) => !open && setFlowToRename(null)}
        onConfirm={handleRename}
      />

      <ConfirmDialog
        open={Boolean(flowToDelete)}
        onOpenChange={(open) => {
          if (!open && !deleteAgent.isLoading) setFlowToDelete(null)
        }}
        variant="destructive"
        pending={deleteAgent.isLoading}
        title={t('agents.deleteTitle')}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('agents.confirmDelete')}
        onConfirm={handleDelete}
        description={
          flowToDelete
            ? t('agents.deleteDescription', {
                name: resolveLocalizedText(
                  flowToDelete.title,
                  t('agents.unnamedAgent'),
                ),
              })
            : t('agents.deleteFallback')
        }
      >
        {flowToDelete ? (
          <Suspense>
            <RunHistoryNote agentId={flowToDelete.id} />
          </Suspense>
        ) : null}
      </ConfirmDialog>
    </>
  )
}
