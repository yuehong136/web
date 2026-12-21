import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import isEqual from 'lodash/isEqual'
import {
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  FilePenLine,
  History,
  LocateFixed,
  Sparkles,
} from 'lucide-react'
import {
  briefs,
  type BriefReceipt,
  type HandoffTask,
} from '@/api/creative-brief'
import type { Feedback, Room } from '@/api/creative-reviews'
import { teamKeys, type Scope } from '@/api/creative-team'
import { newId } from '@/api/creative'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { getCurrentLanguage } from '@/locales/i18n'
import { dateTime, Problem, Tool, useText } from './common'
import { TaskList, Meter } from './brief-tasks'
import { QuoteView } from './brief-quote'
import { StudioList } from './studio-list'
import { stamp, groupNotes } from './screening-model'
import styles from './screening-brief.css?inline'

function active(item: BriefReceipt) {
  return item.state === 'queued' || item.state === 'running'
}
function RecordTitle({ item }: { item: BriefReceipt }) {
  const tx = useText()
  return (
    <span>
      {tx(
        item.model
          ? 'bfAdvice'
          : item.parent_id
            ? 'bfSavedVersion'
            : 'bfEdited',
      )}{' '}
      · {dateTime(item.created_at)}
    </span>
  )
}
type Stage = 'pick' | 'history' | 'quote' | 'view'
type Props = {
  scope: Scope
  room: Room
  jump: (n: Feedback) => void
  dirty: (v: boolean) => void
  visible: boolean
  busy: (v: boolean) => void
}
export function ScreeningBrief({
  scope,
  room,
  jump,
  dirty,
  visible,
  busy,
}: Props) {
  const tx = useText()
  const cache = useQueryClient()
  const queryKey = [...teamKeys.detail(scope, room.id), 'handoff']
  const list = useQuery({
    queryKey,
    queryFn: ({ signal }) => briefs.list(scope, room, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: (q) =>
      q.state.data?.some(active) ? 1800 : visible ? 15000 : false,
  })
  const recent = list.data ?? []
  const waiting = recent.find(active)
  const [ids, pick] = useState<string[]>([])
  const [view, show] = useState<Stage>('pick')
  const [opened, open] = useState<BriefReceipt>()
  const [edits, set] = useState<HandoffTask[]>()
  const [guard, ask] = useState(false)
  const [sending, lock] = useState(false)
  const [back, from] = useState<Stage>('pick')
  const source = opened && (recent.find((i) => i.id === opened.id) ?? opened)
  const roots = useMemo(() => groupNotes(room.notes).roots, [room.notes])
  const selected = roots.filter((n) => ids.includes(n.id))
  const tasks = edits ?? source?.tasks ?? []
  const changed = !!edits && !isEqual(edits, source?.tasks)
  const key = useRef<{ stamp: string; id: string } | null>(null)
  const reset = (stage: Stage) => {
    set(undefined)
    open(undefined)
    show(stage)
  }
  const read = (receipt: BriefReceipt, origin: Stage = 'pick') => {
    cache.setQueryData<BriefReceipt[]>(queryKey, (prev) =>
      [receipt, ...(prev ?? []).filter((item) => item.id !== receipt.id)].slice(
        0,
        20,
      ),
    )
    set(undefined)
    open(receipt)
    from(origin)
    show('view')
  }
  const save = useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async () => {
      const input = {
        tasks,
        parent_id: source?.id ?? null,
        language:
          source?.language ??
          (getCurrentLanguage().startsWith('zh')
            ? ('zh' as const)
            : ('en' as const)),
      }
      const value = JSON.stringify(input)
      if (key.current?.stamp !== value)
        key.current = { id: newId(), stamp: value }
      return briefs.save(scope, room, input, key.current.id)
    },
    onSuccess: (item) => {
      key.current = null
      read(item, back)
      void list.refetch()
    },
  })
  const blocked = sending || save.isPending
  useEffect(() => {
    busy(blocked)
    return () => busy(false)
  }, [blocked, busy])
  useEffect(() => {
    dirty(changed)
    return () => dirty(false)
  }, [changed, dirty])
  const leave = () => {
    if (blocked) return
    if (changed) ask(true)
    else reset(view === 'view' ? back : 'pick')
  }
  const manual = () => {
    open(undefined)
    from('pick')
    set(
      selected.map((n) => ({
        note_id: n.id,
        department: 'direction',
        action: n.body,
        check: '',
      })),
    )
    show('view')
  }
  const all = selected.length === roots.length && !!roots.length
  return (
    <section className="bf-panel" aria-label={tx('bfHandoff')}>
      <style>{styles}</style>
      <div className="bf-top">
        {view !== 'pick' && (
          <Tool label={tx('bfBack')} disabled={blocked} onClick={leave}>
            <ArrowLeft />
          </Tool>
        )}
        <strong>
          {source ? (
            <RecordTitle item={source} />
          ) : (
            tx(view === 'history' ? 'bfHistory' : 'bfHandoff')
          )}
        </strong>
        {view === 'pick' && recent.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => show('history')}>
            <History />
            {tx('bfHistory')}
          </Button>
        )}
        {view === 'view' && changed && <small>{tx('unsaved')}</small>}
      </div>
      <Problem
        reason={save.error ?? list.error}
        dismiss={save.error ? save.reset : undefined}
      >
        {list.error && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void list.refetch()}
          >
            {tx('rvRetry')}
          </Button>
        )}
      </Problem>
      {view === 'history' && (
        <div className="bf-scroll">
          {recent.map((item) => (
            <button
              type="button"
              className="bf-pass"
              key={item.id}
              onClick={() => read(item, 'history')}
            >
              <strong>
                <RecordTitle item={item} />
              </strong>
              <small>
                {tx(item.state)} · {tx('bfTaskCount', { n: item.notes.length })}
              </small>
              <Meter item={item} />
              <ChevronRight />
            </button>
          ))}
        </div>
      )}
      {view === 'pick' && (
        <>
          {waiting && (
            <Button size="sm" variant="secondary" onClick={() => read(waiting)}>
              <Sparkles />
              {tx(waiting.state)}
              <ChevronRight />
            </Button>
          )}
          {roots.length ? (
            <>
              <div className="bf-count">
                <output>{tx('bfPick', { n: selected.length })}</output>
                {(selected.length > 0 || roots.length <= 8) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      pick(
                        all || roots.length > 8 ? [] : roots.map((n) => n.id),
                      )
                    }
                  >
                    {tx(all || roots.length > 8 ? 'bfClear' : 'bfAll')}
                  </Button>
                )}
              </div>
              <StudioList
                className="bf-list"
                count={roots.length}
                estimate={96}
                active={-1}
                rowKey={(i) => roots[i].id}
                label={tx('bfStart')}
              >
                {(i) => {
                  const n = roots[i],
                    checked = ids.includes(n.id)
                  return (
                    <div className="bf-option" data-picked={checked}>
                      <Checkbox
                        aria-label={tx('bfAdd', { name: n.body.slice(0, 90) })}
                        checked={checked}
                        disabled={!checked && selected.length >= 8}
                        onCheckedChange={(v) =>
                          pick((old) =>
                            v
                              ? [...old, n.id]
                              : old.filter((id) => id !== n.id),
                          )
                        }
                      />
                      <div>
                        <button
                          type="button"
                          title={tx('bfLocate')}
                          className="bf-seek"
                          onClick={() => jump(n)}
                        >
                          <LocateFixed />
                          <code>
                            {room.kind === 'board' ? tx('board') : stamp(n)}
                          </code>
                        </button>
                        <p>{n.body}</p>
                        <small>
                          {[
                            n.author,
                            n.guest ? tx('rvExternal') : '',
                            n.resolved
                              ? tx('rvDone')
                              : n.blocking
                                ? tx('rvMust')
                                : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </div>
                    </div>
                  )
                }}
              </StudioList>
              <footer>
                <p className="rv-tip">{tx('bfPickTip')}</p>
                <div className="bf-actions">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!selected.length}
                    onClick={manual}
                  >
                    <FilePenLine />
                    {tx('bfManual')}
                  </Button>
                  <Button
                    size="sm"
                    disabled={
                      !selected.length ||
                      !!waiting ||
                      !!list.error ||
                      list.isPending
                    }
                    onClick={() => show('quote')}
                  >
                    <Sparkles />
                    {tx('bfAI')}
                    <ChevronRight />
                  </Button>
                </div>
              </footer>
            </>
          ) : (
            <div className="rv-vacant">
              <ClipboardList />
              {tx('bfEmpty')}
            </div>
          )}
        </>
      )}
      {view === 'quote' && (
        <QuoteView
          scope={scope}
          room={room}
          selected={selected}
          busy={blocked}
          locked={lock}
          receive={(item) => read(item)}
          sync={() => void list.refetch()}
        />
      )}
      {view === 'view' &&
        (source && source.state !== 'complete' ? (
          <div className="rv-vacant">
            <Sparkles />
            <strong>{tx(source.state)}</strong>
            {active(source) ? (
              <output>{tx('bfAwait')}</output>
            ) : (
              <Problem
                reason={
                  source.error === 'invalid_plan' ? 'bfInvalid' : source.error
                }
              />
            )}
            <Meter item={source} />
          </div>
        ) : (
          <TaskList
            room={room}
            tasks={tasks}
            edit={set}
            dirty={changed}
            source={source}
            busy={blocked}
            save={() => save.mutate()}
            jump={jump}
          />
        ))}
      <ConfirmDialog
        open={guard}
        onOpenChange={ask}
        onConfirm={() => {
          ask(false)
          reset(back)
        }}
        title={tx('bfAbandon')}
        description={tx('bfUnsaved')}
        cancelLabel={tx('bfContinue')}
        confirmLabel={tx('rvDiscard')}
        variant="destructive"
      />
    </section>
  )
}
