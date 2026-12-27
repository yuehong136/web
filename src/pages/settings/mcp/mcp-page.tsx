import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Check,
  Copy,
  MessagesSquare,
  Plus,
  RefreshCw,
  TestTube,
  Wrench,
} from 'lucide-react'
import { CollectionTemplate } from '@/components/page-templates/collection-template'
import { BulkActionBar } from '@/components/patterns/bulk-action-bar'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import {
  DataTable,
  type DataTableColumn,
} from '@/components/patterns/data-table'
import { FilterBar } from '@/components/patterns/filter-bar'
import type { HeaderAction } from '@/components/patterns/header-actions'
import { InlineStats } from '@/components/patterns/inline-stats'
import { ListTime } from '@/components/patterns/list-time'
import {
  PageEmptyState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { MCPServerActions } from '@/components/mcp/mcp-server-actions'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useIsTight } from '@/hooks/use-media-query'
import {
  getServerTools,
  useFetchMCPServers,
  useMCPStats,
  useTestMCPConnection,
} from '@/hooks/use-mcp-request'
import { useHomePlace } from '@/lib/chat-runs/home-activity'
import { toast } from '@/lib/toast'
import { cn, copyToClipboard } from '@/lib/utils'
import type { MCPServer } from '@/types/mcp'
import { useSettingsCrumbs } from '../use-settings-crumbs'
import { MCPBatchPanel } from './mcp-batch-panel'
import { MCPServerDialogs, type ServerDialogState } from './mcp-server-dialogs'
import { MCPTestPanel } from './mcp-test-panel'
import { MCPToolsPanel } from './mcp-tools-panel'
import {
  isMCPTab,
  protocolLabel,
  serverUpdatedAt,
  type MCPTab,
} from './mcp-utils'

/** A server with discovered tools is ready (as in the footer stats). */
function ToolCount({ server, label }: { server: MCPServer; label?: string }) {
  const count = getServerTools(server).length
  return (
    <span className="inline-flex items-center gap-space-xs tabular-nums">
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-radius-full',
          count ? 'bg-success-fg' : 'bg-fg-subtle',
        )}
      />
      {label} {count}
    </span>
  )
}

/**
 * MCP servers: one list with a side panel whose tabs run tools, batch
 * import/export/delete and connection tests. `?tab=` opens the panel and
 * `?server=` scopes it, so the retired sub-pages redirect here.
 */
export function MCPPage() {
  const homePlace = useHomePlace()
  const { t } = useTranslation()
  const crumbs = useSettingsCrumbs()
  const tight = useIsTight()
  const [params, setParams] = useSearchParams()
  const tab = isMCPTab(params.get('tab')) ? (params.get('tab') as MCPTab) : null
  const serverId = params.get('server')
  const [search, setSearch] = useState('')
  const [protocols, setProtocols] = useState<string[]>([])
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [checkedIds, setSelectedIds] = useState<string[]>([])
  const [dialog, setDialog] = useState<ServerDialogState>(null)
  /** How often the server beside the list was edited: its test starts over. */
  const [edits, setEdits] = useState(0)
  const [returnFocus, setReturnFocus] = useState<HTMLElement | null>(null)
  const openDialog = (next: ServerDialogState, opener: HTMLElement | null) => {
    setReturnFocus(opener)
    setDialog(next)
  }
  const [testingId, setTestingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const keywords = useDebouncedValue(search.trim(), 300)

  const serversQuery = useFetchMCPServers({
    keywords: keywords || undefined,
    page: 1,
    page_size: 100,
  })
  const stats = useMCPStats()
  const testConnection = useTestMCPConnection()
  const servers = useMemo(
    () => serversQuery.data?.mcp_servers ?? [],
    [serversQuery.data],
  )
  const rows = useMemo(
    () =>
      servers
        .filter(
          (server) =>
            !protocols.length || protocols.includes(server.server_type),
        )
        .sort((a, b) =>
          sort === 'newest'
            ? serverUpdatedAt(b) - serverUpdatedAt(a)
            : serverUpdatedAt(a) - serverUpdatedAt(b),
        ),
    [servers, protocols, sort],
  )
  // The shared table retains selection across pages. MCP has one result
  // window, so a filter, refresh or lost permission must discard hidden IDs
  // before either the table or a batch action receives the next render.
  const visibleIds = new Set(
    serversQuery.isError || serversQuery.isPending
      ? []
      : rows.map((server) => server.id),
  )
  const selectedIds = checkedIds.filter((id) => visibleIds.has(id))
  if (selectedIds.length !== checkedIds.length) setSelectedIds(selectedIds)
  const activeServer = servers.find((server) => server.id === serverId) ?? null

  const openPanel = (next: MCPTab, server?: MCPServer | null) =>
    setParams(
      (previous) => {
        const nextParams = new URLSearchParams(previous)
        nextParams.set('tab', next)
        if (server === null) nextParams.delete('server')
        else if (server) nextParams.set('server', server.id)
        return nextParams
      },
      { replace: true },
    )
  const closePanel = () =>
    setParams(
      (previous) => {
        const nextParams = new URLSearchParams(previous)
        nextParams.delete('tab')
        nextParams.delete('server')
        return nextParams
      },
      { replace: true },
    )

  const quickTest = async (server: MCPServer) => {
    setTestingId(server.id)
    try {
      const tools = await testConnection.mutateAsync(server.id)
      toast.success(t('mcp.servers.testSuccess', { count: tools.length }))
      void serversQuery.refetch()
    } catch {
      // The domain mutation reports the failure.
    } finally {
      setTestingId(null)
    }
  }
  const copyUrl = async (server: MCPServer) => {
    try {
      await copyToClipboard(server.url)
      setCopiedId(server.id)
      toast.success(t('mcp.servers.copySuccess'))
      window.setTimeout(() => setCopiedId(null), 2000)
    } catch {
      toast.error(t('mcp.servers.copyFailed'))
    }
  }

  const panelOpen = tab !== null
  // The panel names the address it is about; the list beside it keeps to what
  // tells one server from the next.
  const wideOnly = (column: DataTableColumn<MCPServer>) =>
    panelOpen ? [] : [column]
  const columns: DataTableColumn<MCPServer>[] = [
    {
      key: 'name',
      header: t('mcp.servers.columns.name'),
      // Name and address share what the fixed columns leave and shorten there,
      // so a long address cannot push the row's actions out of sight.
      className: 'w-1/2 max-w-0',
      cell: (server) => (
        <div className="flex min-w-0 items-center gap-space-sm">
          <EntityAvatar
            name={server.name}
            seed={server.id}
            kind="mcp"
            tone="kind"
            size="md"
          />
          <div className="min-w-0">
            <button
              type="button"
              className="max-w-full truncate rounded-radius-sm text-left font-medium text-fg outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-line-focus"
              onClick={() => openPanel('tools', server)}
            >
              {server.name}
            </button>
            {server.description ? (
              <p
                className="truncate text-xs text-fg-subtle"
                title={server.description}
              >
                {server.description}
              </p>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: t('mcp.servers.columns.type'),
      width: '6rem',
      hideBelow: 'sm',
      cell: (server) => protocolLabel(server.server_type),
    },
    ...wideOnly({
      key: 'url',
      header: t('mcp.servers.columns.url'),
      hideBelow: 'xl',
      className: 'w-1/2 max-w-0',
      cell: (server) => (
        <Button
          variant="ghost"
          size="sm"
          className="max-w-full min-w-0 justify-start px-space-xs font-normal text-fg-muted"
          title={server.url}
          aria-label={t('mcp.servers.actions.copyAddress', {
            name: server.name,
          })}
          onClick={() => void copyUrl(server)}
        >
          <span className="min-w-0 truncate font-mono text-xs">
            {server.url}
          </span>
          {copiedId === server.id ? (
            <Check
              className="size-icon-sm text-success-fg"
              aria-hidden="true"
            />
          ) : (
            <Copy className="size-icon-sm" aria-hidden="true" />
          )}
        </Button>
      ),
    }),
    {
      key: 'tools',
      header: t('mcp.servers.columns.tools'),
      width: '5rem',
      align: 'end',
      cell: (server) => <ToolCount server={server} />,
    },
    ...wideOnly({
      key: 'updated',
      header: t('mcp.servers.columns.updatedAt'),
      width: '8rem',
      hideBelow: 'xl',
      cell: (server) => (
        <ListTime
          className="block text-fg-muted"
          value={serverUpdatedAt(server) || null}
          fallback="—"
        />
      ),
    }),
  ]

  const hasFilters = Boolean(search.trim() || protocols.length)
  const addButton = (
    <Button
      size="sm"
      leftIcon={<Plus className="size-icon-sm" aria-hidden="true" />}
      onClick={(event) => openDialog({ mode: 'create' }, event.currentTarget)}
    >
      {t('mcp.servers.create')}
    </Button>
  )
  const actions: HeaderAction[] = [
    {
      key: 'refresh',
      label: t('mcp.servers.refresh'),
      icon: (
        <RefreshCw
          className={cn(
            serversQuery.isFetching &&
              'animate-spin motion-reduce:animate-none',
          )}
          aria-hidden="true"
        />
      ),
      iconOnly: true,
      variant: 'ghost',
      size: 'icon',
      disabled: serversQuery.isFetching,
      onSelect: () => void serversQuery.refetch(),
    },
    {
      key: 'playground',
      label: t('mcp.servers.playgroundTitle'),
      icon: <MessagesSquare aria-hidden="true" />,
      iconOnly: tight,
      variant: 'ghost',
      to: homePlace,
    },
    {
      key: 'workbench',
      label: t('mcp.workbench.open'),
      icon: <Wrench aria-hidden="true" />,
      variant: 'ghost',
      pressed: panelOpen,
      onSelect: () => openPanel(tab ?? 'tools', activeServer),
    },
    {
      key: 'create',
      label: t('mcp.servers.create'),
      icon: <Plus aria-hidden="true" />,
      primary: true,
      onSelect: (opener) => openDialog({ mode: 'create' }, opener),
    },
  ]
  const panelTitle = activeServer?.name ?? t('mcp.workbench.title')

  return (
    <>
      <CollectionTemplate
        title={t('mcp.servers.title')}
        crumbs={crumbs}
        actions={actions}
        filterBar={
          <FilterBar
            search={{
              value: search,
              onChange: setSearch,
              placeholder: t('mcp.servers.searchPlaceholder'),
            }}
            filters={[
              {
                key: 'protocol',
                label: t('mcp.servers.columns.type'),
                value: protocols,
                options: [
                  { value: 'streamable-http', label: 'Streamable HTTP' },
                  { value: 'sse', label: 'SSE' },
                ],
              },
            ]}
            onFilterChange={(_, value) => setProtocols(value)}
            onClearFilters={() => setProtocols([])}
            sort={{
              value: sort,
              onChange: (value) => setSort(value as 'newest' | 'oldest'),
              options: [
                { value: 'newest', label: t('mcp.servers.descending') },
                { value: 'oldest', label: t('mcp.servers.ascending') },
              ],
            }}
          />
        }
        state={
          serversQuery.isPending
            ? 'loading'
            : serversQuery.isError
              ? 'error'
              : rows.length === 0
                ? 'empty'
                : 'content'
        }
        errorState={
          <PageErrorState
            title={t('mcp.servers.loadFailed')}
            description={null}
            retryLabel={t('common.retry')}
            onRetry={() => void serversQuery.refetch()}
          />
        }
        emptyState={
          <PageEmptyState
            title={t(hasFilters ? 'mcp.servers.noMatch' : 'mcp.servers.empty')}
            description={t(
              hasFilters
                ? 'mcp.servers.noMatchDescription'
                : 'mcp.servers.emptyDescription',
            )}
            action={hasFilters ? undefined : addButton}
          />
        }
        footerNote={
          <InlineStats
            aria-busy={stats.isLoading}
            items={[
              {
                key: 'servers',
                label: t('mcp.servers.stats.totalServers'),
                value: stats.totalServers,
              },
              {
                key: 'ready',
                label: t('mcp.servers.stats.readyServers'),
                value: stats.activeServers,
                tone: stats.activeServers ? 'success' : 'default',
              },
              {
                key: 'tools',
                label: t('mcp.servers.stats.availableTools'),
                value: stats.totalTools,
              },
            ]}
          />
        }
        bulkActions={
          <BulkActionBar
            count={selectedIds.length}
            onClear={() => setSelectedIds([])}
          >
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openPanel('batch')}
            >
              {t('mcp.workbench.tabs.batch')}
            </Button>
          </BulkActionBar>
        }
        inspector={{
          open: panelOpen,
          onOpenChange: (open) => (open ? undefined : closePanel()),
          title: panelTitle,
          description: activeServer?.url,
          scopeKey: 'mcp-workbench',
          content: (
            <Tabs
              value={tab ?? 'tools'}
              onValueChange={(value) => openPanel(value as MCPTab)}
              className="flex flex-col"
            >
              <TabsList
                aria-label={t('mcp.workbench.tabsLabel')}
                className="w-full"
              >
                <TabsTrigger value="tools">
                  {t('mcp.workbench.tabs.tools')}
                </TabsTrigger>
                <TabsTrigger value="batch">
                  {t('mcp.workbench.tabs.batch')}
                </TabsTrigger>
                <TabsTrigger value="test">
                  {t('mcp.workbench.tabs.test')}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="tools" className="mt-space-base">
                <MCPToolsPanel
                  servers={servers}
                  serverId={activeServer?.id ?? null}
                />
              </TabsContent>
              <TabsContent value="batch" className="mt-space-base">
                <MCPBatchPanel
                  selectedIds={selectedIds}
                  onSelectionCleared={() => setSelectedIds([])}
                />
              </TabsContent>
              <TabsContent value="test" className="mt-space-base">
                <MCPTestPanel
                  key={activeServer ? `${activeServer.id}:${edits}` : 'new'}
                  server={activeServer}
                />
              </TabsContent>
            </Tabs>
          ),
        }}
      >
        <DataTable
          label={t('mcp.servers.title')}
          columns={columns}
          rows={rows}
          getRowId={(server) => server.id}
          record={(server) => ({
            title: server.name,
            leading: (
              <EntityAvatar
                name={server.name}
                seed={server.id}
                kind="mcp"
                tone="kind"
                size="md"
              />
            ),
            facts: [
              {
                key: 'tools',
                value: (
                  <ToolCount
                    server={server}
                    label={t('mcp.servers.columns.tools')}
                  />
                ),
              },
              {
                key: 'type',
                label: t('mcp.servers.columns.type'),
                value: protocolLabel(server.server_type),
              },
              {
                key: 'url',
                label: t('mcp.servers.columns.url'),
                value: server.url,
              },
            ],
          })}
          activeRowId={panelOpen ? (activeServer?.id ?? undefined) : undefined}
          onRowClick={(server) => openPanel(tab ?? 'tools', server)}
          selection={{
            selectedIds,
            onSelectedIdsChange: setSelectedIds,
            rowLabel: (server) =>
              t('mcp.servers.selectServer', { name: server.name }),
          }}
          rowActions={(server) => (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-fg-muted"
                loading={testingId === server.id}
                aria-label={t('mcp.servers.actions.testAddress', {
                  name: server.name,
                })}
                onClick={() => void quickTest(server)}
              >
                {testingId === server.id ? null : (
                  <TestTube className="size-icon-sm" aria-hidden="true" />
                )}
              </Button>
              <MCPServerActions
                server={server}
                onEdit={(target, opener) =>
                  openDialog({ mode: 'edit', server: target }, opener ?? null)
                }
                onCopy={(target) => void copyUrl(target)}
                onDelete={(target, opener) =>
                  openDialog({ mode: 'delete', server: target }, opener)
                }
              />
            </>
          )}
        />
      </CollectionTemplate>
      <MCPServerDialogs
        state={dialog}
        returnFocus={returnFocus}
        onClose={() => setDialog(null)}
        onSaved={() => {
          if (dialog?.mode === 'edit' && dialog.server.id === serverId)
            setEdits((count) => count + 1)
          void serversQuery.refetch()
        }}
        onDeleted={(id) => {
          setSelectedIds((ids) => ids.filter((item) => item !== id))
          if (id === serverId) closePanel()
        }}
      />
    </>
  )
}
