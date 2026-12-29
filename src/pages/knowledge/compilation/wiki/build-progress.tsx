import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Logs } from 'lucide-react'
import { TaskProgress } from '@/components/patterns/task-group'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

/** Worker output may include document names, provider responses and stack traces.
 * Only translate known events and display bounded counters, never the raw line. */
function event(line: string) {
  if (line === 'Queued structure rebuild') return { key: 'queued' } as const
  if (line === 'Reading compiled document structures')
    return { key: 'running' } as const
  if (/^Published \d{1,9} structure records\.$/.test(line))
    return { key: 'complete' } as const
  if (
    /^(Structure build failed|Compiled structures changed before admission)/.test(
      line,
    )
  )
    return { key: 'failed' } as const
  if (/^created task \w+$/i.test(line)) return { key: 'queued' } as const
  if (/^Compiling (wiki|artifact|skill|structure)$/i.test(line))
    return { key: 'running' } as const
  if (/^Compiled (wiki|artifact|skill|structure)$/i.test(line))
    return { key: 'complete' } as const
  if (/^Pause requested|\[Canceled\]$/i.test(line))
    return { key: 'buildStopped' } as const
  if (/^(?:\[ERROR\]|ERROR:|Traceback\b)/i.test(line))
    return { key: 'failed' } as const
  const batch = /^Compiling structure batch (\d{1,9}) for template /i.exec(line)
  if (batch) return { key: 'logBatch', number: batch[1] } as const
  const pages = /^wiki REFINE: (\d{1,9})\/(\d{1,9}) pages written\b/i.exec(line)
  if (pages)
    return { key: 'logPages', done: pages[1], total: pages[2] } as const
  if (/^wiki MAP:/i.test(line)) return { key: 'logMap' } as const
  if (/^wiki REDUCE:/i.test(line)) return { key: 'logReduce' } as const
  if (/^wiki PLAN:/i.test(line)) return { key: 'logPlan' } as const
  if (/^wiki REFINE:/i.test(line)) return { key: 'logRefine' } as const
  return { key: 'logHidden' } as const
}

export function buildEvents(message: string) {
  return message
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-100)
    .map((line) => {
      const time = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?=\s)/.exec(line)?.[0]
      return { time, ...event(time ? line.slice(time.length).trim() : line) }
    })
}

export function progressPercent(progress: number) {
  if (!Number.isFinite(progress) || progress <= 0) return 0
  return progress >= 1 ? 100 : Math.min(99, Math.round(progress * 100))
}

type ProgressProps = {
  progress: number
  message: string
  title: string
  action?: ReactNode
}

export function BuildProgress({
  progress,
  message,
  title,
  action,
  inSheet,
}: ProgressProps & { inSheet?: boolean }) {
  const { t } = useTranslation()
  const list = useRef<HTMLOListElement>(null)
  const follow = useRef(true)
  const percent = progressPercent(progress)
  const rows = buildEvents(message)
  useLayoutEffect(() => {
    if (list.current && follow.current)
      list.current.scrollTop = list.current.scrollHeight
  }, [message])
  const label = t('knowledge.compilation.taskLog')
  return (
    <section className="wiki-build" aria-label={title}>
      <div className="flex flex-wrap items-center gap-space-sm">
        <strong className="min-w-0 flex-1 text-base font-medium">
          {title}
        </strong>
        {progress >= 0 && (
          <span className="text-sm text-fg-muted tabular-nums">{percent}%</span>
        )}
        {action}
      </div>
      {progress >= 0 && (
        <TaskProgress
          value={percent}
          max={100}
          label={title}
          description={`${percent}%`}
        />
      )}
      {!inSheet && (
        <h3 className="text-xs font-medium text-fg-muted">{label}</h3>
      )}
      {rows.length ? (
        <ol
          ref={list}
          aria-label={label}
          className="wiki-build-log scroll-area"
          onScroll={({ currentTarget: el }) => {
            follow.current =
              el.scrollHeight - el.clientHeight - el.scrollTop < 8
          }}
        >
          {rows.map(({ time, key, ...counts }, index) => (
            <li
              key={index}
              className={key === 'failed' ? 'text-danger-fg' : undefined}
            >
              {time && (
                <time className="text-fg-muted tabular-nums">{time}</time>
              )}
              <span>{t(`knowledge.compilation.${key}`, counts)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-fg-muted">
          {t('knowledge.compilation.logMissing')}
        </p>
      )}
    </section>
  )
}

export function BuildLogSheet({
  update = false,
  ...props
}: ProgressProps & { update?: boolean }) {
  const { t } = useTranslation()
  const label = t(
    update
      ? 'knowledge.compilation.viewUpdateLogs'
      : 'knowledge.compilation.viewLog',
  )
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <Logs aria-hidden className="size-icon-sm" />
          {label}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t('knowledge.compilation.taskLog')}</SheetTitle>
          <SheetDescription>{props.title}</SheetDescription>
        </SheetHeader>
        <BuildProgress
          {...props}
          inSheet
          title={
            props.progress >= 1
              ? t('knowledge.compilation.complete')
              : props.progress < 0
                ? props.message.startsWith('Pause requested')
                  ? t('knowledge.compilation.buildStopped')
                  : t('knowledge.compilation.buildFailed')
                : t('knowledge.compilation.running')
          }
        />
      </SheetContent>
    </Sheet>
  )
}
