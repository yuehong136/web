import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { GitCompareArrows, Rocket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { agentVersionListQueryOptions } from '@/hooks/use-agent-query'
import { useAuthStore } from '@/stores/auth'
import { AgentCanvasCategory, type AgentDsl } from '@/types/agent'
import { Publication } from './publication'
import { VersionHistory, type Version } from './history'

export interface VersionDialogProps {
  canvasId: string
  title: string
  canvasCategory?: string
  /** Has a history, but is neither published nor copied. */
  pipeline?: boolean
  /** Only the owner can save, and so restore. */
  ownerId?: string
  draft?: () => AgentDsl
  initialTab?: 'history' | 'publish'
  embedded?: boolean
  versions?: Version[]
  isPublished?: boolean
  lastPublishedAt?: number
  publishLoading?: boolean
  /** What the link to the published version carries; empty without a token. */
  publishedToken?: string
  hideModal?: () => void
  onPublish: (note: string) => Promise<boolean | void>
  /** Where a link can be made; left out where none may be handed on. */
  onOpenShare?: () => void
  onOpenWebhook: () => void
  onOpenExplore: () => void
  /** After an earlier version was put back, or could not be. */
  onRestored?: (saved: boolean) => void
}

export function VersionDialog(props: VersionDialogProps) {
  const {
    canvasId,
    title,
    initialTab = 'publish',
    draft,
    embedded,
    canvasCategory,
    pipeline,
    ownerId,
  } = props
  const { t, i18n } = useTranslation()
  // An embedded page knows nothing of who is signed in here; there the server
  // decides.
  const userId = useAuthStore((state) =>
    embedded ? undefined : state.user?.id,
  )
  const [tab, setTab] = useState<string>(initialTab)
  const list = useQuery({
    ...agentVersionListQueryOptions(canvasId),
    enabled: !props.versions && Boolean(canvasId) && tab === 'history',
    retry: false,
    staleTime: 15000,
  })
  const versions = useMemo(() => {
    if (props.versions) return props.versions
    const seen = new Set<string>()
    return (list.data ?? []).map((row, index): Version => {
      const id =
        typeof row.id === 'string' &&
        /^[\w-]+$/.test(row.id) &&
        (!row.user_canvas_id || row.user_canvas_id === canvasId) &&
        !seen.has(row.id)
          ? row.id
          : ''
      if (id) seen.add(id)
      const name =
        [row.title, row.description].find(
          (value) => typeof value === 'string' && value.trim(),
        ) || t('agent.delivery.version.unnamed', { number: index + 1 })
      return {
        id,
        name,
        createdAt: row.create_time || row.create_date || '',
        updatedAt: row.update_time || row.update_date,
        release: row.release === true,
        empty: row.empty,
        description:
          typeof row.description === 'string' && row.description !== name
            ? row.description
            : undefined,
      }
    })
  }, [canvasId, list.data, props.versions, t])
  const timestamp = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [i18n.language],
  )
  // A list that could not be refreshed is still a list.
  const failed = !props.versions && list.isError && !list.data
  const loading = !props.versions && list.isPending
  const history =
    loading || failed || versions.length === 0 ? (
      <div className="grid h-full min-h-0 place-items-center overflow-auto">
        <div className="flex flex-col items-center gap-space-base px-space-md text-center text-sm text-fg-muted">
          <GitCompareArrows aria-hidden className="size-icon-lg" />
          <output>
            {t(
              failed
                ? 'agent.delivery.checkpoint.listFailed'
                : loading
                  ? 'agent.delivery.checkpoint.loading'
                  : 'agent.delivery.version.historyEmpty',
            )}
          </output>
          {failed ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void list.refetch()}
            >
              {t('common.retry')}
            </Button>
          ) : (
            !loading &&
            !pipeline && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setTab('publish')}
              >
                {t('agent.delivery.checkpoint.publishDraft')}
              </Button>
            )
          )}
        </div>
      </div>
    ) : (
      <VersionHistory
        canvasId={canvasId}
        title={title}
        versions={versions}
        timestamp={timestamp}
        draft={draft}
        active={tab === 'history'}
        embedded={embedded}
        allowCopy={canvasCategory === AgentCanvasCategory.AGENT}
        pipeline={pipeline}
        foreign={!!ownerId && !!userId && ownerId !== userId}
        onRestored={() => props.hideModal?.()}
        onSettled={props.onRestored}
      />
    )

  if (pipeline)
    return (
      <div className="h-[min(38rem,76dvh)] border-t border-line">{history}</div>
    )

  return (
    <Tabs
      value={tab}
      onValueChange={setTab}
      className="flex h-[min(38rem,76dvh)] min-h-0 flex-col"
    >
      <TabsList
        className="shrink-0 gap-space-sm px-space-md sm:gap-space-md sm:px-space-lg"
        aria-label={t('agent.delivery.checkpoint.title')}
      >
        <TabsTrigger value="history">
          <GitCompareArrows aria-hidden />
          {t('agent.delivery.version.history')}
        </TabsTrigger>
        <TabsTrigger value="publish">
          <Rocket aria-hidden />
          {t('agent.delivery.checkpoint.publishDraft')}
        </TabsTrigger>
      </TabsList>
      <TabsContent forceMount value="history" className="mt-0 min-h-0 flex-1">
        {history}
      </TabsContent>
      <TabsContent
        value="publish"
        forceMount
        className="scroll-area mt-0 min-h-0 flex-1 overflow-auto"
      >
        <Publication {...props} timestamp={timestamp} />
      </TabsContent>
    </Tabs>
  )
}
