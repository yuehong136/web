import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  ChevronDown,
  CircleCheck,
  GitCommitHorizontal,
  History,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  agentQueryKeys,
  agentVersionQueryOptions,
} from '@/hooks/use-agent-query'
import { cn } from '@/lib/utils'
import type { AgentDsl, AgentFlow } from '@/types/agent'
import { isBlankCanvas } from '../adapters/version'
import { VersionActions } from './actions'
import { VersionChanges } from './changes'
import { compareSnapshots } from './compare'
import { CopyDialog, type CopySource } from './copy-dialog'
import { RestoreDialog, type RestoreSource } from './restore-dialog'
import { readSnapshot, readVersion } from './snapshot'
import './history.css'

export interface Version {
  id: string
  name: string
  createdAt: string | number
  updatedAt?: string | number
  description?: string
  release?: boolean
  /** Only the start is on it. */
  empty?: boolean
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
  pipeline?: boolean
  /** Somebody else's agent, which can be read but not saved. */
  foreign?: boolean
  /** An earlier version is on the canvas. */
  onRestored: () => void
  /** Tells a host page whether the canvas was saved. */
  onSettled?: (saved: boolean) => void
}

function useSnapshot(
  canvasId: string,
  id: string,
  active: boolean,
  pipeline?: boolean,
) {
  const select = useCallback(
    (raw: AgentFlow) => readVersion(raw, canvasId, id, pipeline),
    [canvasId, id, pipeline],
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
  pipeline,
  foreign,
  onRestored,
  onSettled,
}: HistoryProps) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [sourceId, setSourceId] = useState<string>()
  const [compareId, setCompareId] = useState('')
  const [copy, setCopy] = useState<CopySource>()
  const [restore, setRestore] = useState<RestoreSource>()
  const [timelineOpen, setTimelineOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const summaryId = useId()
  const names = useMemo(() => {
    const counts = new Map<string, number>()
    for (const v of versions) counts.set(v.name, (counts.get(v.name) ?? 0) + 1)
    return counts
  }, [versions])
  // Who comes here with an empty canvas is looking for the one that was lost.
  const [lost] = useState(() => {
    const flow = client.getQueryData<AgentFlow>(agentQueryKeys.detail(canvasId))
    return !!flow && isBlankCanvas(flow.dsl)
  })
  const found = lost ? versions.find((v) => v.id && !v.empty) : undefined
  const source =
    sourceId === undefined
      ? (found ?? versions.find((v) => v.id))
      : versions.find((v) => v.id === sourceId)
  const destination = versions.find((v) => v.id && v.id === compareId)
  const from = useSnapshot(canvasId, source?.id ?? '', active, pipeline)
  const to = useSnapshot(canvasId, destination?.id ?? '', active, pipeline)
  const current = useMemo(() => {
    if (!active || !draft) return null
    try {
      // As it would come back from the server.
      return readSnapshot(JSON.stringify(draft()))
    } catch {
      return null
    }
  }, [active, draft])
  const origin = from.isError ? null : from.data
  const target = compareId ? (to.isError ? null : to.data) : current
  const changes = useMemo(
    () => (origin && target ? compareSnapshots(origin, target) : null),
    [origin, target],
  )
  const made = ({ createdAt }: Version) => {
    const created = new Date(createdAt).getTime()
    return Number.isFinite(created) ? timestamp.format(created) : ''
  }
  const time = (version: Version) => {
    const created = made(version)
    if (created) return t('agent.delivery.version.created', { time: created })
    const { updatedAt } = version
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
  // It can be far down the list.
  const list = useRef<HTMLOListElement>(null)
  const foundId = found?.id
  useEffect(() => {
    if (foundId)
      list.current
        ?.querySelector('[aria-pressed="true"]')
        ?.scrollIntoView({ block: 'nearest' })
  }, [foundId])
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
          ref={list}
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
                    {item.empty && (
                      <span className="mt-space-xs block text-xs leading-relaxed text-fg-muted">
                        {t('agent.delivery.checkpoint.emptyBadge')}
                      </span>
                    )}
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
              className="flex min-h-[var(--control-height)] min-w-0 items-center text-sm font-semibold"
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
          {found && source === found && (
            <p className="mb-space-base text-sm">
              {t('agent.delivery.checkpoint.foundLost')}
            </p>
          )}
          {busy ? (
            <output className="text-sm text-fg-muted">
              {t('agent.delivery.checkpoint.loading')}
            </output>
          ) : source?.empty && !from.isError && !origin ? (
            <p className="text-sm text-fg-muted">
              {t('agent.delivery.checkpoint.notRestorable.empty')}
            </p>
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
        {source && origin && (
          <VersionActions
            canvasId={canvasId}
            version={source}
            snapshot={origin}
            current={current}
            published={versions.some((version) => version.release)}
            allowCopy={allowCopy}
            pipeline={pipeline}
            foreign={foreign}
            loading={from.isFetching}
            onCopy={() => {
              setSourceId(source.id)
              setCopy({
                versionId: source.id,
                label: label(source),
                snapshot: origin,
              })
            }}
            onRestore={(version) => {
              // Saving the current canvas adds a version to the list.
              setSourceId(source.id)
              setRestore({ ...version, name: source.name, time: made(source) })
            }}
          />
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
      {restore && (
        <RestoreDialog
          source={restore}
          canvasId={canvasId}
          onClose={() => setRestore(undefined)}
          onRestored={onRestored}
          onSettled={onSettled}
        />
      )}
    </div>
  )
}
