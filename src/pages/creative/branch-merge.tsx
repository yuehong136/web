import { lazy, Suspense, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import isEqual from 'lodash/isEqual'
import {
  Check,
  ChevronDown,
  ChevronRight,
  GitMerge,
  GitBranch,
  RotateCw,
} from 'lucide-react'
import { creative } from '@/api/creative'
import type { Cut, Branch, Snapshot } from '@/api/creative-document'
import {
  teams,
  teamKeys,
  type ConflictChoices,
  type MergePlan,
  type Scope,
} from '@/api/creative-team'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogBody,
  DialogTitle,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { useDesk, useSession } from './session'
import { isDirty } from './desk'
import { Problem, Tool, useText } from './common'
import {
  changedFields,
  directionChanges,
  conflictTitle,
  itemNames,
  remaining,
  unlocked,
  type Conflict,
} from './merge-model'
import styles from './branch-merge.css?inline'

const DeltaList = lazy(() =>
  import('./screening-delta').then((m) => ({ default: m.DeltaList })),
)
type Side = ConflictChoices[string]
const sides: Side[] = ['current', 'incoming']
function Decision({
  conflict,
  names,
  choice,
  pick,
}: {
  conflict: Conflict
  names: Map<string, string>
  choice?: Side
  pick: (value: Side) => void
}) {
  const tx = useText()
  const [limit, more] = useState(12)
  const rows = changedFields(conflict, names, tx, limit)
  return (
    <div>
      <fieldset className="tm-merge-grid" aria-label={tx('tmDecide')}>
        <div className="tm-head">{tx('tmProperty')}</div>
        <div className="tm-head">{tx('tmBasis')}</div>
        {sides.map((side) => (
          <Button
            size="sm"
            key={side}
            variant={choice === side ? 'default' : 'outline'}
            aria-pressed={choice === side}
            onClick={() => pick(side)}
          >
            {choice === side ? <Check /> : <GitBranch />}
            {tx(side === 'current' ? 'tmHere' : 'tmThere')}
          </Button>
        ))}
        {rows.slice(0, limit).map((row, i) => (
          <div className="tm-line" key={i}>
            <div className="tm-field">{row.label}</div>
            {row.values.map((v, j) => (
              <div key={j} data-picked={j > 0 && choice === sides[j - 1]}>
                {/^[#][0-9a-f]{6}$/i.test(v) && (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: v }}
                    className="tm-color"
                  />
                )}
                {v}
              </div>
            ))}
          </div>
        ))}
      </fieldset>
      {rows.length > limit && (
        <Button variant="outline" size="sm" onClick={() => more(limit + 48)}>
          <ChevronDown />
          {tx('tmShowMore')}
        </Button>
      )}
    </div>
  )
}
function Summary({
  plan,
  doc,
  prev,
}: {
  plan: MergePlan
  doc: Cut
  prev: Cut
}) {
  const tx = useText()
  const [limit, more] = useState(8)
  const risk = unlocked(prev, doc)
  const changes = directionChanges(prev, doc)
  const { items, audio, format } = plan.delta
  return (
    <div className="tm-results">
      <strong>{tx('tmReplace')}</strong>
      {!!risk && <span className="tm-risk">{tx('tmRisk', { n: risk })}</span>}
      {!isEqual(prev.book, doc.book) && <span>{tx('sceneBookChanged')}</span>}
      {!isEqual(prev.shots, doc.shots) && <span>{tx('shotsChanged')}</span>}
      {changes.length > 0 && (
        <div className="tm-direction-list">
          {changes.slice(0, limit).map((row) => (
            <div key={row.key}>
              <small>
                {row.title} · {tx(row.label)}
              </small>
              {row.before && <del>{row.before}</del>}
              <span>{row.after || '—'}</span>
            </div>
          ))}
          {limit < changes.length && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => more(limit + 12)}
            >
              {tx('tmShowMore')}
            </Button>
          )}
        </div>
      )}
      <Suspense fallback={<output>{tx('checkEdit')}</output>}>
        {(items.length > 0 || audio || format) && (
          <DeltaList delta={plan.delta} />
        )}
        {plan.board.board && <DeltaList delta={plan.board} />}
      </Suspense>
    </div>
  )
}
type Base = {
  scope: Scope
  from: Branch
  to: Branch
  close: () => void
  refresh: () => void
}
function Resolve({
  scope,
  origin,
  first,
  close,
  refresh,
}: Base & { origin: Snapshot; first: MergePlan }) {
  const tx = useText()
  const { assets, store } = useSession()
  const base = useDesk((s) => s.base)
  const [picks, change] = useState<ConflictChoices>({})
  const [at, go] = useState(0)
  const { current, incoming, conflicts } = first
  const names = useMemo(
    () => itemNames([origin.revision.document, base.document], origin.assets),
    [origin, base],
  )
  const total = conflicts.length
  const left = total - Object.keys(picks).length
  const result = useQuery({
    queryKey: [
      ...teamKeys.info(scope),
      'resolve',
      current.id,
      incoming.id,
      picks,
    ],
    queryFn: ({ signal }) =>
      teams.merge(scope, current.id, incoming.id, picks, signal),
    enabled: !!total && !left,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const ready = total ? (left ? undefined : result.data) : first
  const doc = ready?.document
  const same = doc && isEqual(base.document, doc)
  const selected = conflicts[at]
  const chosen = selected && picks[selected.key]
  const err = useDesk((s) => s.failure)
  const dirty = useDesk(isDirty)
  const show = () => {
    const s = store.getState()
    if (!doc || !ready || isDirty(s) || s.base.id !== current.id) return
    assets(origin.assets)
    const n = ready.delta.items.find((row) => row.after !== null)
    if (
      s.audition('revision', () => ({
        document: doc,
        focus: n?.id ?? doc.clips[0]?.id,
        frame: n?.after ?? 0,
      }))
    ) {
      if (!n && ready.board.board) store.setState({ view: 'board' })
      else if (n) store.setState({ view: 'cut' })
      close()
    }
  }
  return (
    <>
      <DialogBody className="tm-body">
        <div className="tm-progress">
          <strong>{tx(total ? 'tmCount' : 'tmAutomatic', { n: total })}</strong>
          {total > 0 && (
            <output>
              {tx(left ? 'tmRemaining' : 'tmResolved', { n: left })}
            </output>
          )}
          <small>
            {tx('tmBasis')} · {first.base.label}
          </small>
        </div>
        {selected && (
          <>
            <div className="tm-step">
              <SelectWithSearch
                ariaLabel={tx('tmPicks')}
                value={selected.key}
                onChange={(key) => {
                  const idx = conflicts.findIndex((n) => n.key === key)
                  if (idx >= 0) go(idx)
                }}
                options={conflicts.map((c, i) => ({
                  value: c.key,
                  label:
                    (picks[c.key] ? '✓ ' : '') +
                    (i + 1) +
                    ' / ' +
                    total +
                    ' · ' +
                    conflictTitle(c.key, names, tx),
                }))}
              />
              {left > 0 && (
                <Tool
                  disabled={left === 1 && !chosen}
                  label={tx('tmNext')}
                  onClick={() => {
                    const key = remaining(picks, conflicts, at)
                    if (key) go(conflicts.findIndex((n) => n.key === key))
                  }}
                >
                  <ChevronRight />
                </Tool>
              )}
            </div>
            <Decision
              key={selected.key}
              conflict={selected}
              names={names}
              choice={chosen}
              pick={(side) => change({ ...picks, [selected.key]: side })}
            />
            <small>
              {tx(
                selected.key.startsWith('shots/') &&
                  selected.key.split('/').length === 3
                  ? 'tmFocused'
                  : 'tmContext',
              )}
            </small>
          </>
        )}
        {result.isFetching && <output>{tx('checkEdit')}</output>}
        {same ? (
          <p>{tx('tmNoChange')}</p>
        ) : (
          doc &&
          ready && <Summary prev={base.document} doc={doc} plan={ready} />
        )}
        <Problem reason={result.error ?? err}>
          {result.error && (
            <Button size="sm" variant="outline" onClick={refresh}>
              {tx('tmReload')}
            </Button>
          )}
        </Problem>
        {dirty && <p>{tx('commitFirst')}</p>}
      </DialogBody>
      <DialogFooter>
        <small>{tx(left ? 'tmHold' : 'tmTry')}</small>
        <Button variant="outline" onClick={close}>
          {tx('cancel')}
        </Button>
        <Button
          disabled={
            !doc || !!same || dirty || !!result.error || result.isFetching
          }
          onClick={show}
        >
          <GitMerge />
          {tx('tmReview')}
        </Button>
      </DialogFooter>
    </>
  )
}
function Proposal(props: Base) {
  const { scope, from, refresh } = props
  const tx = useText()
  const base = useDesk((s) => s.base)
  const source = useQuery({
    queryKey: [...teamKeys.info(scope), 'combine', base.id, from.id],
    queryFn: async ({ signal }) => {
      const origin = await creative.open(scope.pid, from.id, signal)
      const first = await teams.merge(
        scope,
        base.id,
        origin.revision.id,
        {},
        signal,
      )
      return { origin, first }
    },
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
  if (!source.data)
    return (
      <DialogBody>
        {source.error ? (
          <Problem reason={source.error}>
            <Button size="sm" variant="outline" onClick={refresh}>
              {tx('tmReload')}
            </Button>
          </Problem>
        ) : (
          <output>{tx('checkEdit')}</output>
        )}
      </DialogBody>
    )
  return (
    <Resolve {...props} {...source.data} key={source.data.first.incoming.id} />
  )
}
export function BranchMerge({ close }: { close: () => void }) {
  const tx = useText()
  const { store, data, owner, pid } = useSession()
  const bid = data.revision.branch_id
  const to = data.branches.find((b) => b.id === bid)!
  const options = data.branches.filter((b) => b.id !== bid)
  const [id, select] = useState(options[0]?.id)
  const [serial, reload] = useState(0)
  const from = options.find((b) => b.id === id)
  const refresh = () => reload((n) => n + 1)
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent size="xl" className="tm-merge" modal>
        <style>{styles}</style>
        <DialogHeader>
          <DialogTitle>{tx('tmMerge')}</DialogTitle>
          <div className="tm-step">
            <SelectWithSearch
              ariaLabel={tx('tmFrom')}
              options={options.map((b) => ({ label: b.title, value: b.id }))}
              value={id}
              onChange={(v) => {
                if (v) {
                  store.setState({ failure: null })
                  select(v)
                }
              }}
            />
            <span>{tx('tmInto', { name: to.title })}</span>
            <Tool label={tx('tmReload')} onClick={refresh}>
              <RotateCw />
            </Tool>
          </div>
        </DialogHeader>
        {from && (
          <Proposal
            scope={{ owner, pid, bid }}
            from={from}
            to={to}
            close={close}
            refresh={refresh}
            key={from.id + serial}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
