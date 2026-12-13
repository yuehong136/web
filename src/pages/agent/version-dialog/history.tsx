import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  ChevronDown,
  CircleCheck,
  CopyPlus,
  Download,
  GitCommitHorizontal,
  History,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Marker, MarkerContent, MarkerIcon } from '@/components/ui/marker'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { agentVersionQueryOptions } from '@/hooks/use-agent-query'
import { downloadJsonFile } from '@/lib/download'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import type { AgentDsl, AgentFlow } from '@/types/agent'
import { VersionChanges } from './changes'
import { compareSnapshots } from './compare'
import { CopyDialog, type CopySource } from './copy-dialog'
import {
  isAgentSnapshot,
  exportGraph,
  readSnapshot,
  readVersion,
} from './snapshot'
import './history.css'

export interface Version {
  id: string
  name: string
  createdAt: string | number
  updatedAt?: string | number
  description?: string
  release?: boolean
}

type HistoryProps = {
  canvasId: string
  title: string
  versions: Version[]
  timestamp: Intl.DateTimeFormat
  active: boolean
  draft?: () => AgentDsl
  embedded?: boolean
  allowCopy: boolean
}

function useSnapshot(canvasId: string, id: string, active: boolean) {
  const select = useCallback(
    (raw: AgentFlow) => readVersion(raw, canvasId, id),
    [canvasId, id],
  )
  return useQuery({
    ...agentVersionQueryOptions(canvasId, id),
    enabled: active && Boolean(id),
    select,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

function VersionError({
  failed,
  retry,
}: {
  failed?: boolean
  retry?: () => void
}) {
  const { t } = useTranslation()
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-space-sm text-sm text-fg-muted"
    >
      {t(
        failed
          ? 'agent.delivery.checkpoint.fetchFailed'
          : 'agent.delivery.checkpoint.unavailable',
      )}
      {retry && (
        <Button type="button" size="sm" variant="outline" onClick={retry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}

export function VersionHistory({
  canvasId,
  title,
  versions,
  timestamp,
  active,
  draft,
  embedded,
  allowCopy,
}: HistoryProps) {
  const { t } = useTranslation()
  const [sourceId, setSourceId] = useState<string>()
  const [compareId, setCompareId] = useState('')
  const [copy, setCopy] = useState<CopySource>()
  const [timelineOpen, setTimelineOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const summaryId = useId()
  const names = useMemo(() => {
    const counts = new Map<string, number>()
    for (const v of versions) counts.set(v.name, (counts.get(v.name) ?? 0) + 1)
    return counts
  }, [versions])
  const source = versions.find((v) =>
    sourceId === undefined ? Boolean(v.id) : v.id === sourceId,
  )
  const destination = versions.find((v) => v.id && v.id === compareId)
  const from = useSnapshot(canvasId, source?.id ?? '', active)
  const to = useSnapshot(canvasId, destination?.id ?? '', active)
  const current = useMemo(() => {
    if (!active || compareId || !draft) return null
    try {
      return readSnapshot(draft())
    } catch {
      return null
    }
  }, [active, compareId, draft])
  const origin = from.isError ? null : from.data
  const target = compareId ? (to.isError ? null : to.data) : current
  const changes = useMemo(
    () => (origin && target ? compareSnapshots(origin, target) : null),
    [origin, target],
  )
  const copyable = origin && isAgentSnapshot(origin)
  const time = ({ createdAt, updatedAt }: Version) => {
    const created = new Date(createdAt).getTime()
    if (Number.isFinite(created))
      return t('agent.delivery.version.created', {
        time: timestamp.format(created),
      })
    const updated = new Date(updatedAt ?? '').getTime()
    return Number.isFinite(updated)
      ? t('agent.delivery.version.updated', { time: timestamp.format(updated) })
      : t('agent.delivery.version.noTime')
  }
  const label = (item: Version) =>
    (names.get(item.name) ?? 0) > 1 ? item.name + ' · ' + time(item) : item.name
  function selectVersion(version: Version) {
    if (compareId === version.id) setCompareId('')
    setSourceId(version.id)
    setTimelineOpen(false)
    if (timelineOpen) toggle.current?.focus()
  }
  function exportVersion() {
    if (!origin || !source) return
    try {
      downloadJsonFile(exportGraph(origin), source.name + '.json')
    } catch {
      toast.error(t('agent.delivery.checkpoint.exportFailed'))
    }
  }
  const busy =
    active &&
    ((Boolean(source) && from.isFetching) ||
      (Boolean(destination) && to.isFetching))
  return (
    <div className="agent-version-history grid h-full min-h-0">
      <div className="agent-version-list min-h-0 min-w-0 border-line bg-sunken">
        <button
          type="button"
          ref={toggle}
          onClick={() => setTimelineOpen((v) => !v)}
          aria-expanded={timelineOpen}
          aria-label={t('agent.delivery.checkpoint.versionChoice')}
          aria-describedby={summaryId}
          className="flex w-full min-w-0 items-center gap-space-sm px-space-md py-space-base text-left text-sm focus-ring-inset md:hidden"
        >
          <History
            aria-hidden
            className="size-icon-sm shrink-0 text-fg-muted"
          />
          <span id={summaryId} className="min-w-0 flex-1">
            <span className="block truncate font-medium">
              {source?.name || t('agent.delivery.checkpoint.versionChoice')}
            </span>
            {source && (
              <span className="block text-xs text-fg-muted">
                {time(source)}
                {source.release && (
                  <span className="ms-space-sm font-medium text-success-fg">
                    {t('agent.delivery.version.releasedBadge')}
                  </span>
                )}
              </span>
            )}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              'size-icon-sm shrink-0',
              timelineOpen && 'rotate-180',
            )}
          />
        </button>
        <ol
          aria-label={t('agent.delivery.version.history')}
          className={cn(
            'scroll-area min-h-0 overflow-y-auto overscroll-contain md:block',
            !timelineOpen && 'hidden',
          )}
        >
          {versions.map((item, index) => {
            const selected = source === item
            return (
              <li
                key={item.id || 'missing-' + index}
                className="relative pb-space-xs last:pb-0"
              >
                <button
                  type="button"
                  disabled={!item.id}
                  aria-pressed={selected}
                  onClick={() => selectVersion(item)}
                  className={cn(
                    'flex w-full min-w-0 items-start gap-space-sm rounded-radius-lg border p-space-base text-left text-sm wrap-anywhere focus-ring disabled:opacity-60',
                    selected
                      ? 'border-line bg-surface shadow-elevation-low'
                      : 'border-transparent hover:bg-fill-hover',
                  )}
                >
                  <span className="relative flex w-4 shrink-0 justify-center self-stretch">
                    {index !== versions.length - 1 && (
                      <span
                        aria-hidden
                        className="agent-version-link absolute w-px bg-line"
                      />
                    )}
                    {selected ? (
                      <CircleCheck
                        aria-hidden
                        className="mt-space-2xs size-icon-sm text-accent-fg"
                      />
                    ) : (
                      <GitCommitHorizontal
                        aria-hidden
                        className="mt-space-2xs size-icon-sm rotate-90 text-fg-muted"
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-start justify-between gap-x-space-sm gap-y-space-xs">
                      <span
                        className={cn(
                          'font-medium',
                          selected && 'text-accent-fg',
                        )}
                      >
                        {item.name}
                      </span>
                      {item.release && (
                        <span className="text-xs font-medium text-success-fg">
                          {t('agent.delivery.version.releasedBadge')}
                        </span>
                      )}
                    </span>
                    <span className="mt-space-xs block text-xs leading-relaxed text-fg-muted">
                      {time(item)}
                    </span>
                    {item.description && (
                      <span className="mt-space-xs block text-xs leading-relaxed text-fg-muted">
                        {item.description}
                      </span>
                    )}
                    {!item.id && (
                      <span className="text-xs text-fg-muted">
                        {t('agent.delivery.checkpoint.missingId')}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
      <section className="flex min-h-0 min-w-0 flex-col">
        <div className="agent-version-comparison grid min-w-0 items-end gap-space-sm border-b border-line-subtle">
          <div className="hidden min-w-0 md:grid md:gap-space-xs">
            <span className="text-xs text-fg-muted">
              {t('agent.delivery.checkpoint.from')}
            </span>
            <h3
              title={source ? label(source) : undefined}
              className="flex min-h-[var(--control-height)] items-center text-sm font-semibold"
            >
              <span className="truncate">{source ? label(source) : null}</span>
            </h3>
          </div>
          <ArrowRight
            aria-hidden
            className="mb-space-sm hidden size-icon-sm text-fg-subtle md:block"
          />
          <div className="flex min-w-0 items-center gap-space-sm md:grid md:gap-space-xs">
            <span className="shrink-0 text-xs text-fg-muted">
              {t('agent.delivery.checkpoint.compareTo')}
            </span>
            <div className="min-w-0 flex-1">
              <Select
                value={compareId ? 'version:' + compareId : 'draft'}
                onValueChange={(value) =>
                  setCompareId(value === 'draft' ? '' : value.slice(8))
                }
              >
                <SelectTrigger
                  aria-label={t('agent.delivery.checkpoint.compareTo')}
                >
                  {compareId && !destination ? (
                    t('agent.delivery.checkpoint.missingId')
                  ) : (
                    <SelectValue />
                  )}
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">
                    {t('agent.delivery.checkpoint.draft')}
                  </SelectItem>
                  {versions
                    .filter((v) => v.id && v.id !== source?.id)
                    .map((item) => (
                      <SelectItem value={'version:' + item.id} key={item.id}>
                        {label(item)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <div
          key={JSON.stringify([source?.id, compareId])}
          aria-busy={busy}
          className="agent-version-changes scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {busy ? (
            <output className="text-sm text-fg-muted">
              {t('agent.delivery.checkpoint.loading')}
            </output>
          ) : !source || !origin ? (
            <VersionError
              failed={from.isError}
              retry={source ? () => void from.refetch() : undefined}
            />
          ) : compareId && !target ? (
            <VersionError
              failed={to.isError}
              retry={destination ? () => void to.refetch() : undefined}
            />
          ) : !changes ? (
            <output className="text-sm text-fg-muted">
              {t('agent.delivery.checkpoint.draftMissing')}
            </output>
          ) : (
            <VersionChanges data={changes} />
          )}
        </div>
        {/* shadcn/ui CheckpointDemo (MIT). Its action uses our selected, read-only snapshot. */}
        {source && origin && (
          <div className="shrink-0 px-space-md py-space-base md:px-space-lg">
            <Marker variant="separator" className="gap-space-xs">
              <MarkerContent className="inline-flex max-w-full flex-wrap items-center justify-center gap-space-sm">
                <MarkerIcon className="hidden md:inline-flex">
                  <GitCommitHorizontal />
                </MarkerIcon>
                <span className="hidden max-w-48 truncate md:inline">
                  {source.name}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t('agents.exportJson')}
                  title={t('agents.exportJson')}
                  disabled={from.isFetching}
                  onClick={exportVersion}
                >
                  <Download aria-hidden />
                </Button>
                {allowCopy && copyable && (
                  <Button
                    type="button"
                    disabled={from.isFetching}
                    onClick={(event) => {
                      event.currentTarget.focus({ preventScroll: true })
                      setCopy({
                        versionId: source.id,
                        label: label(source),
                        snapshot: origin,
                      })
                    }}
                  >
                    <CopyPlus aria-hidden />
                    {t('agent.delivery.checkpoint.copy')}
                  </Button>
                )}
              </MarkerContent>
            </Marker>
            {(!copyable || !allowCopy) && (
              <p className="text-sm text-fg-muted">
                {t('agent.delivery.checkpoint.unsupported')}
              </p>
            )}
          </div>
        )}
      </section>
      {copy && (
        <CopyDialog
          source={copy}
          title={title}
          canvasId={canvasId}
          embedded={embedded}
          onClose={() => setCopy(undefined)}
        />
      )}
    </div>
  )
}
