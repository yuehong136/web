import { useLayoutEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  isActive,
  type RunMode,
  type RunSummary,
  type SceneRun,
} from '@/api/creative-runs'
import { dateTime, Problem, Tool, useText } from './common'
import { useDesk } from './session'
import { useArchive } from './use-scene-runs'
import { modeTitles, modes, statuses } from './scene-work'

export type ArchiveScope = {
  mode?: RunMode
  current?: boolean
  attention?: boolean
  pages: string[]
  focus?: string
}

function HistoryRow({
  item,
  live,
  select,
  focused,
}: {
  item: RunSummary
  live?: SceneRun
  select: () => void
  focused: boolean
}) {
  const tx = useText()
  const status = live?.state ?? item.state
  const ready =
    live?.steps.filter((s) => s.state === 'ready').length ?? item.ready
  const uncertain =
    live?.steps.filter((s) => s.state === 'uncertain').length ?? item.uncertain
  const ref = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (focused) ref.current?.focus()
  }, [focused])
  return (
    <button type="button" ref={ref} className="cs-run-row" onClick={select}>
      <span>
        <strong>
          {tx(modeTitles[item.mode])} ·{' '}
          {tx('historyVersion', { n: item.number })}
        </strong>
        <small>{dateTime(item.created_at)}</small>
        {item.model && (
          <small>{[item.model, item.voice].filter(Boolean).join(' · ')}</small>
        )}
        {!!uncertain && (
          <small className="cs-history-unknown">
            {tx('historyCount', { n: uncertain })}
          </small>
        )}
      </span>
      <span
        className="cs-run-count"
        data-active={status === 'paused' || (!!live && isActive(live))}
      >
        {tx(statuses[status])} · {ready}/{item.total}
      </span>
      <ChevronRight />
    </button>
  )
}
type Props = {
  scope: ArchiveScope
  change: (next: ArchiveScope) => void
  live: SceneRun[]
  select: (id: string) => void
  create: () => void
  refresh: () => void
}
export function SceneHistory({
  scope,
  change,
  live,
  select,
  create,
  refresh,
}: Props) {
  const tx = useText()
  const { pages, mode, attention, current, focus } = scope
  const revision = useDesk((s) => s.base.id)
  const before = pages.at(-1)
  const list = useArchive({
    mode,
    attention,
    revision: current ? revision : undefined,
    before,
  })
  const next = list.data?.next
  const reset = (value: Partial<ArchiveScope>) =>
    change({ ...scope, ...value, pages: [], focus: undefined })
  const retry = () => {
    void list.refetch()
    refresh()
  }
  return (
    <>
      <div className="cs-seq-form cs-history">
        <section>
          <div className="cs-line">
            <strong>{tx('runHistory')}</strong>
            <Tool
              label={tx('runRefresh')}
              onClick={retry}
              disabled={list.isFetching}
            >
              <RefreshCw />
            </Tool>
            <Button size="sm" variant="ghost" onClick={create}>
              <Plus />
              {tx('runMake')}
            </Button>
          </div>
          <SegmentedControl
            size="sm"
            fullWidth
            aria-label={tx('historyFilters')}
            value={mode ?? 'all'}
            options={(['all', 'preview', 'script', 'voice'] as const).map(
              (value) => ({
                value,
                label: tx(value === 'all' ? 'overviewAll' : modes[value]),
              }),
            )}
            onValueChange={(v) => reset({ mode: v === 'all' ? undefined : v })}
          />
          <div className="cs-run-scopes">
            <Button
              variant={current ? 'secondary' : 'ghost'}
              aria-pressed={!!current}
              size="sm"
              onClick={() => reset({ current: !current })}
            >
              {tx('historyCurrent')}
            </Button>
            <Button
              variant={attention ? 'secondary' : 'ghost'}
              aria-pressed={!!attention}
              size="sm"
              onClick={() => reset({ attention: !attention })}
            >
              {tx('historyAttention')}
            </Button>
          </div>
        </section>
        <section key={before ?? 'latest'} aria-busy={list.isFetching}>
          {list.isPending && <output>{tx('busy')}</output>}
          {list.error && (
            <Problem reason={list.error}>
              <Button variant="ghost" size="sm" onClick={retry}>
                {tx('retry')}
              </Button>
            </Problem>
          )}
          {list.data && !list.data.items.length && (
            <p>
              {tx(
                current || attention || mode || before
                  ? 'historyNone'
                  : 'runNoHistory',
              )}
            </p>
          )}
          {list.data?.items.map((item) => (
            <HistoryRow
              key={item.id}
              item={item}
              live={live.find((r) => r.id === item.id)}
              focused={focus === item.id}
              select={() => {
                change({ ...scope, focus: item.id })
                select(item.id)
              }}
            />
          ))}
        </section>
      </div>
      {(next || before) && (
        <footer className="cs-run-foot cs-history-nav">
          <Button
            size="sm"
            variant="ghost"
            disabled={!before}
            onClick={() =>
              change({ ...scope, pages: pages.slice(0, -1), focus: undefined })
            }
          >
            <ChevronLeft />
            {tx('historyPrevious')}
          </Button>
          <small>{tx('historyPage', { n: pages.length + 1 })}</small>
          <Button
            size="sm"
            variant="ghost"
            disabled={!next}
            onClick={() =>
              next &&
              change({ ...scope, pages: [...pages, next], focus: undefined })
            }
          >
            {tx('historyNext')}
            <ChevronRight />
          </Button>
        </footer>
      )}
    </>
  )
}
