import { lazy, Suspense, useState } from 'react'
import { generatePath, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ClipboardList, FileInput, LayoutTemplate, Plus } from 'lucide-react'
import { CollectionTemplate } from '@/components/page-templates'
import { PageErrorState, Pager } from '@/components/patterns'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ROUTES } from '@/constants'
import {
  useDeleteAgent,
  useFetchAgentTags,
  useSetAgent,
} from '@/hooks/use-agent-request'
import { useConsumedSearchFlag } from '@/hooks/use-consumed-search-flag'
import {
  buildAgentCanvasPath,
  buildInitialDsl,
  resolveCanvasCategory,
  resolveLocalizedText,
} from '@/lib/agent'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { toast } from '@/lib/toast'
import { importDsl } from '@/pages/agent/utils/dsl-bridge'
import { useAuthStore } from '@/stores/auth'
import { useCollectionView } from '@/stores/collection-view'
import type { AgentCanvasType, AgentFlow } from '@/types/agent'
import { AGENT_PAGE_SIZES } from './agent-list-params'
import { AgentCollection } from './components/agent-collection'
import { AgentEmptyState } from './components/agent-empty-state'
import { AgentSkeleton } from './components/agent-skeleton'
import { AgentTagEditor } from './components/agent-tag-editor'
import { AgentToolbar } from './components/agent-toolbar'
import { CreateAgentDialog } from './components/create-agent-dialog'
import { DuplicateAgentDialog } from './components/duplicate-agent-dialog'
import { ImportAgentDialog, warmImport } from './components/import-agent'
import { RenameAgentDialog } from './components/rename-agent-dialog'
import { useAgentListState } from './hooks/use-agent-list-state'
import { useExportAgent } from './hooks/use-export-agent'
import { useRenameAgent } from './hooks/use-rename-agent'

const RunHistoryNote = lazy(() =>
  import('./components/run-history-note').catch(() => ({
    default: () => null,
  })),
)

export default function AgentsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const currentUserId = useAuthStore((state) => state.user?.id)
  const { search } = useLocation()
  const openGroup = (groupId?: string, name?: string) => {
    const params = new URLSearchParams(search)
    params.delete('create')
    navigate(
      {
        pathname: generatePath(ROUTES.AGENT_COMPILATION, {
          groupId: groupId ?? null,
        }),
        search: params.toString(),
      },
      { state: name ? { name, actor: currentUserId } : null },
    )
  }
  const list = useAgentListState()
  const { agents, total, query, isLoading, filtered } = list
  const [createOpen, setCreateOpen] = useConsumedSearchFlag('create', '1')
  const [importOpen, setImportOpen] = useState(false)
  const [flowToEditTags, setFlowToEditTags] = useState<AgentFlow | null>(null)
  const [flowToDelete, setFlowToDelete] = useState<AgentFlow | null>(null)
  const [flowToCopy, setFlowToCopy] = useState<AgentFlow | null>(null)
  const [flowToRename, setFlowToRename] = useState<AgentFlow | null>(null)

  const { data: tagCounts } = useFetchAgentTags()
  const setAgent = useSetAgent({
    showToast: false,
    errorFeedback: MutationErrorFeedback.Local,
  })
  const renameAgent = useRenameAgent()
  const deleteAgent = useDeleteAgent()
  const exportAgent = useExportAgent()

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

  const handleRename = async (nextTitle: string) => {
    if (!flowToRename) return
    try {
      await renameAgent.rename(flowToRename, nextTitle)
      setFlowToRename(null)
    } catch {
      // Reported by the mutation; the name stays in the dialog for a retry.
    }
  }

  const [viewMode, setViewMode] = useCollectionView(
    'agents',
    isLoading ? undefined : total,
    filtered,
  )
  const pageState = query.isError
    ? 'error'
    : isLoading
      ? 'loading'
      : agents.length
        ? 'content'
        : 'empty'
  // The empty state carries create, template and import; keep them once.
  const firstUse = pageState === 'empty' && !filtered

  return (
    <>
      <CollectionTemplate
        title={t('agents.center')}
        count={isLoading ? undefined : total}
        countLabel={t('agents.resultCount', { count: total })}
        actions={[
          {
            key: 'log',
            label: t('agents.logs'),
            icon: <ClipboardList aria-hidden="true" />,
            variant: 'ghost',
            onSelect: () => navigate('/agents/log'),
          },
          !firstUse && {
            key: 'templates',
            label: t('agents.templatesButton'),
            icon: <LayoutTemplate aria-hidden="true" />,
            variant: 'ghost',
            onSelect: () => navigate('/agent-templates'),
          },
          !firstUse && {
            key: 'import',
            label: t('agents.importJson'),
            icon: <FileInput aria-hidden="true" />,
            variant: 'ghost',
            onIntent: warmImport,
            onSelect: () => setImportOpen(true),
          },
          !firstUse && {
            key: 'create',
            label: t('agents.createAsset'),
            icon: <Plus aria-hidden="true" />,
            primary: true,
            onSelect: () => setCreateOpen(true),
          },
        ]}
        filterBar={
          firstUse ? undefined : (
            <AgentToolbar
              list={list}
              tagCounts={tagCounts}
              view={viewMode}
              onViewChange={setViewMode}
            />
          )
        }
        state={pageState}
        refreshing={query.isFetching && !isLoading}
        loadingState={
          <AgentSkeleton view={viewMode} label={t('agents.loadingTitle')} />
        }
        errorState={
          <PageErrorState
            title={t('agents.loadFailedTitle')}
            description={t('agents.loadFailedDescription')}
            retryLabel={t('common.retry')}
            onRetry={() => {
              void query.refetch()
            }}
          />
        }
        emptyState={
          <AgentEmptyState
            type={filtered ? 'search' : 'list'}
            onCreate={() => setCreateOpen(true)}
            onTemplate={() => navigate('/agent-templates')}
            onImport={() => setImportOpen(true)}
            onReset={list.reset}
          />
        }
        footer={
          <Pager
            page={list.page}
            pageSize={list.pageSize}
            total={total}
            onPageChange={list.setPage}
            pageSizeOptions={AGENT_PAGE_SIZES}
            onPageSizeChange={(pageSize) => list.change({ pageSize })}
          />
        }
      >
        <AgentCollection
          agents={agents}
          onOpenGroup={openGroup}
          view={viewMode}
          timeFormat={list.time}
          currentUserId={currentUserId}
          onOpen={(flow) => navigate(buildAgentCanvasPath(flow.id, flow))}
          onChat={(flow) =>
            navigate(generatePath(ROUTES.AGENT_EXPLORE, { id: flow.id }))
          }
          onViewLogs={(flow) =>
            navigate(`/agents/log?canvas=${encodeURIComponent(flow.id)}`)
          }
          onDelete={setFlowToDelete}
          onExport={(flow) => exportAgent(flow)}
          onRename={setFlowToRename}
          onDuplicate={setFlowToCopy}
          onEditTags={setFlowToEditTags}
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
        onCreateGroup={(name) => openGroup(undefined, name)}
      />

      {importOpen && (
        <ImportAgentDialog
          onClose={() => setImportOpen(false)}
          onImport={handleImport}
        />
      )}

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
