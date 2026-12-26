import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  CloudUpload,
  RotateCcw,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useStore } from 'zustand'
import { TaskGroup, TaskProgress } from '@/components/patterns/task-group'
import { Button } from '@/components/ui/button'
import { playExit } from '@/components/ui/exit-picture'
import { dockMotionClass } from '@/components/ui/overlay-motion'
import { Tooltip } from '@/components/ui/tooltip'
import { TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
import { cn } from '@/lib/utils'
import { RejectedFiles } from './rejected-files'
import {
  cancelUpload,
  dismissUploads,
  isPending,
  retryUpload,
  uploadStore,
  type UploadItem,
  type UploadStatus,
} from './upload-store'
import './upload-dock.css'

/** What needs an eye comes first; what is done moves out of the way. */
const ORDER: UploadStatus[] = [
  'failed',
  'uploading',
  'queued',
  'cancelled',
  'done',
]
const ICONS: Record<UploadStatus, LucideIcon> = {
  failed: CircleAlert,
  uploading: CloudUpload,
  queued: CircleDashed,
  cancelled: CircleSlash,
  done: CircleCheck,
}
const TONES: Record<UploadStatus, string> = {
  failed: 'text-danger-fg',
  uploading: 'text-info-fg',
  queued: 'text-fg-subtle',
  cancelled: 'text-fg-subtle',
  done: 'text-success-fg',
}
/** How long a list without open questions stays before it leaves. */
const LINGER_MS = 5000

function UploadRow({ item }: { item: UploadItem }) {
  const { t } = useTranslation()
  const { id, file, status, progress, parseFailed, errorKey } = item
  const Icon = ICONS[status]
  const pending = isPending(item)
  const retryable = status === 'failed' || status === 'cancelled' || parseFailed
  const state =
    status === 'uploading'
      ? progress < 100
        ? `${progress}%`
        : t('knowledge.uploads.status.storing')
      : t(`knowledge.uploads.status.${status}`)
  const problem = parseFailed
    ? 'knowledge.uploads.errors.parse'
    : status === 'failed'
      ? errorKey
      : undefined
  const action = t(
    pending
      ? 'knowledge.uploads.cancel'
      : parseFailed
        ? 'knowledge.uploads.retryParse'
        : 'knowledge.uploads.retry',
  )
  return (
    <li className="upload-dock-row" data-status={status}>
      <div className="flex min-h-[var(--control-height-sm)] min-w-0 items-center gap-space-xs">
        <TraceLine className="flex-1">
          <TraceIcon className={TONES[status]}>
            <Icon />
          </TraceIcon>
          <TraceTitle title={file.name} className="flex-1 text-fg">
            {file.name}
          </TraceTitle>
          <span className={cn('shrink-0 text-xs tabular-nums', TONES[status])}>
            {state}
          </span>
        </TraceLine>
        {pending || retryable ? (
          <Tooltip content={action}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('knowledge.uploads.actionFor', {
                action,
                name: file.name,
              })}
              onClick={() => (pending ? cancelUpload(id) : retryUpload(id))}
            >
              {pending ? (
                <X aria-hidden="true" />
              ) : (
                <RotateCcw aria-hidden="true" />
              )}
            </Button>
          </Tooltip>
        ) : null}
      </div>
      {status === 'uploading' ? (
        <TaskProgress label={file.name} max={100} value={progress} />
      ) : null}
      {problem ? (
        <p
          className={cn(
            'text-xs text-pretty',
            parseFailed ? 'text-warning-fg' : 'text-danger-fg',
          )}
        >
          {t(problem)}
        </p>
      ) : null}
    </li>
  )
}

/**
 * The knowledge base's uploads, docked over the bottom right corner. Leaves on
 * its own when everything has arrived, and waits while someone is using it.
 */
export function UploadDock({ datasetId }: { datasetId: string }) {
  const { t } = useTranslation()
  const dockRef = useRef<HTMLElement>(null)
  const hasFocus = useRef(false)
  // While someone points at the list or moves through it, its rows stay where
  // they are: a file that finishes must not push another one's button away.
  const [heldOrder, setHeldOrder] = useState<string[]>()
  const held = heldOrder !== undefined
  // Over a phone's list the dock starts as one line.
  const [narrow] = useState(
    () => window.matchMedia?.('(max-width: 40rem)').matches ?? false,
  )
  const { items: all, rejected: allRejected } = useStore(uploadStore)
  const items = useMemo(() => {
    const own = all.filter((item) => item.datasetId === datasetId)
    const place = ({ id, status }: UploadItem) => {
      if (!heldOrder) return ORDER.indexOf(status)
      const index = heldOrder.indexOf(id)
      return index < 0 ? heldOrder.length : index
    }
    return own.sort((a, b) => place(a) - place(b))
  }, [all, datasetId, heldOrder])
  const rejected = useMemo(
    () => allRejected.filter((file) => file.datasetId === datasetId),
    [allRejected, datasetId],
  )

  const wanted = items.filter((item) => item.status !== 'cancelled')
  const count = (status: UploadStatus) =>
    items.filter((item) => item.status === status).length
  const done = count('done')
  const failed = count('failed')
  const busy = items.some(isPending)
  const troubled =
    failed > 0 || rejected.length > 0 || items.some((item) => item.parseFailed)
  const size = wanted.reduce((sum, { file }) => sum + file.size, 0)
  const sent = wanted.reduce(
    (sum, { file, progress }) => sum + (file.size * progress) / 100,
    0,
  )

  useLayoutEffect(() => {
    const dock = dockRef.current
    return () => {
      if (dock) playExit(dock)
    }
  }, [])

  // A button goes away once its file is done, and the browser would leave the
  // focus nowhere without saying so: this list could then never be left.
  useLayoutEffect(() => {
    const dock = dockRef.current
    if (held && hasFocus.current && !dock?.contains(document.activeElement))
      dock?.focus({ preventScroll: true })
  }, [items, held])

  const leaving = !busy && !troubled && !held
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => dismissUploads(datasetId), LINGER_MS)
    return () => clearTimeout(timer)
  }, [leaving, datasetId])

  const hold = () =>
    setHeldOrder((order) => order ?? items.map((item) => item.id))

  const progressText = busy
    ? t('knowledge.uploads.progress', { done, total: wanted.length })
    : undefined
  const title = busy
    ? t('knowledge.uploads.running')
    : failed
      ? t('knowledge.uploads.failed', { count: failed })
      : done
        ? t('knowledge.uploads.done', { count: done })
        : items.length
          ? t('knowledge.uploads.cancelled')
          : t('knowledge.uploads.rejected', { count: rejected.length })

  return (
    <section
      ref={dockRef}
      tabIndex={-1}
      aria-label={t('knowledge.uploads.label')}
      data-slot="upload-dock"
      className={cn('upload-dock focus-ring', dockMotionClass)}
      onPointerEnter={hold}
      onPointerLeave={(event) => {
        if (!event.currentTarget.querySelector(':focus-visible'))
          setHeldOrder(undefined)
      }}
      onFocus={() => {
        hasFocus.current = true
        hold()
      }}
      onBlur={(event) => {
        const dock = event.currentTarget
        if (dock.contains(event.relatedTarget)) return
        hasFocus.current = false
        if (!dock.matches(':hover')) setHeldOrder(undefined)
      }}
    >
      <output aria-atomic="true" className="sr-only">
        {progressText ?? title}
      </output>
      <span
        aria-hidden="true"
        className="upload-dock-line"
        data-busy={busy || undefined}
        style={{ scale: `${size ? sent / size : 1} 1` }}
      />
      <TaskGroup
        title={title}
        icon={
          busy ? (
            <CloudUpload className="text-info-fg" />
          ) : failed || !done ? (
            <CircleAlert className={failed ? 'text-danger-fg' : undefined} />
          ) : (
            <CircleCheck className="text-success-fg" />
          )
        }
        autoOpen={!narrow || (!busy && troubled)}
        description={progressText}
        actions={
          <>
            {failed > 1 && !busy ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-xs"
                onClick={() =>
                  items
                    .filter((item) => item.status === 'failed')
                    .forEach((item) => retryUpload(item.id))
                }
              >
                {t('knowledge.uploads.retryAll')}
              </Button>
            ) : null}
            {busy ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-xs"
                onClick={() =>
                  items
                    .filter(isPending)
                    .forEach((item) => cancelUpload(item.id))
                }
              >
                {t('knowledge.uploads.cancelAll')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('knowledge.uploads.close')}
                onClick={() => dismissUploads(datasetId)}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </>
        }
      >
        <div className="upload-dock-list scroll-area">
          {items.length ? (
            <ul className="divide-y divide-line-subtle">
              {items.map((item) => (
                <UploadRow key={item.id} item={item} />
              ))}
            </ul>
          ) : null}
          <RejectedFiles files={rejected} />
        </div>
      </TaskGroup>
    </section>
  )
}
