import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  History,
  LayoutList,
  LoaderCircle,
  Plus,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
} from '@/components/ui/dialog'
import { working } from '@/api/creative-missions'
import { dateTime, Problem, useText } from './common'
import { useDesk, useSession } from './session'
import { type Director, useDirector } from './use-director'
import { stateLabel } from './director-model'
import { useMissionAddress } from './use-mission-address'
import { DirectorMonitor } from './director-monitor'
import { DirectorBrief } from './director-brief'
import { ReviewMonitor } from './review-sheet'
import { ReviewDesk } from './review-desk'
import { DirectorResults } from './director-results'
import { DirectorProposal } from './director-proposal'
import { SequenceSwitch } from './sequence-scope'
import { SequenceDesk } from './sequence-desk'
import { DirectorApproval } from './director-approval'
import './director.css'
import './director-review.css'
import './director-monitor.css'

function Log({ d }: { d: Director }) {
  const { history: h, state, patch, show } = d
  const tx = useText()
  return (
    <Dialog open={state.history} onOpenChange={(history) => patch({ history })}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{tx('daLog')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="da-log">
          <Problem reason={h.error} />
          {h.isPending && <output>{tx('loading')}</output>}
          {!h.isPending && !h.isError && !d.latest && (
            <p>{tx('daNoHistory')}</p>
          )}
          {h.data?.pages
            .flatMap((page) => page.items)
            .map((item) => (
              <button
                type="button"
                key={item.id}
                className="da-history-item"
                aria-current={item.id === state.id}
                onClick={() => show(item.id)}
              >
                <span aria-hidden="true">
                  {working(item) ? (
                    <LoaderCircle className="motion-safe:animate-spin" />
                  ) : item.kind === 'batch' ? (
                    <LayoutList />
                  ) : (
                    <Sparkles />
                  )}
                </span>
                <span>
                  <strong>
                    {item.title || item.model?.name || tx('daTreatment')}
                  </strong>
                  <small>
                    {item.mode === 'review'
                      ? tx('sqReview') + ' · '
                      : item.mode === 'sequence'
                        ? tx('sqMode') + ' · '
                        : ''}
                    {tx(item.kind === 'plan' ? 'daPlan' : 'daBatch')} ·{' '}
                    {tx('vLabel', { n: item.number })} ·{' '}
                    {dateTime(item.created_at)}
                  </small>
                </span>
                <span>
                  <b>{tx(stateLabel(item.state))}</b>
                  {item.kind === 'batch' && (
                    <small>
                      {item.completed} / {item.count}
                    </small>
                  )}
                </span>
                <ChevronRight aria-hidden="true" />
              </button>
            ))}
          {h.hasNextPage && (
            <Button
              variant="ghost"
              disabled={h.isFetchingNextPage}
              onClick={() => void h.fetchNextPage()}
            >
              {tx('daMore')}
            </Button>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
function Steps({ d }: { d: Director }) {
  const tx = useText()
  const reviewing = d.state.screen || !!d.mission?.scope.inspect_id
  const stage = reviewing
    ? d.state.screen
      ? 0
      : d.mission?.kind === 'plan'
        ? 1
        : 2
    : d.mission?.kind === 'batch'
      ? 2
      : d.mission
        ? 1
        : 0
  const steps = reviewing
    ? (['vqInspect', 'vqReport', 'vqFixLocal'] as const)
    : (['daBrief', 'daPlan', 'daBatch'] as const)
  return (
    <ol className="da-steps">
      {steps.map((label, i) => (
        <li
          key={label}
          aria-current={i === stage ? 'step' : undefined}
          data-complete={i < stage}
        >
          <span>{i < stage ? <Check /> : i + 1}</span>
          {tx(label)}
        </li>
      ))}
    </ol>
  )
}
function useNavigation(d: Director, leave: () => void) {
  const handle = useEffectEvent((e: KeyboardEvent) => {
    const el = e.target
    if (
      e.defaultPrevented ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.isComposing ||
      !(el instanceof HTMLElement) ||
      d.state.history ||
      document.querySelector(
        'dialog[open],[role="dialog"],[role="alertdialog"],[role="listbox"],[role="menu"]',
      )
    )
      return
    if (
      el.closest(
        'textarea,input,select,[contenteditable=true],[role=slider],[role=combobox]',
      )
    )
      return
    if (e.key === 'Escape') {
      if (d.state.large) d.patch({ large: false })
      else if (d.state.review) d.cancel()
      else if (d.state.screen && !d.write.isPending) {
        d.dismiss()
        d.patch({ screen: false })
      } else if (d.state.remix) d.patch({ remix: false })
      else if (!d.write.isPending) leave()
      e.preventDefault()
      return
    }
    if (el.closest('[role=radio],[role=tab],[role=slider]')) return
    if (
      (d.state.screen && !d.state.review) ||
      (d.scope.arc && !d.state.id && !d.state.review)
    )
      return
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (step && d.focused) {
      const next = d.shown[d.shown.indexOf(d.focused) + step]
      if (next) d.patch({ focus: next.id })
      e.preventDefault()
    }
  })
  useEffect(() => {
    function key(e: KeyboardEvent) {
      handle(e)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
}
function Fallback({ d, children }: { d: Director; children: ReactNode }) {
  const tx = useText()
  const pending = d.state.id && (!d.mission || !d.source)
  if (!pending) return children
  return (
    <section className="da-empty">
      {d.query.error || d.original.error ? (
        <Problem reason={d.query.error ?? d.original.error}>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void (d.query.error ? d.query.refetch() : d.original.refetch())
            }
          >
            {tx('retry')}
          </Button>
        </Problem>
      ) : (
        <output>{tx('loading')}</output>
      )}
    </section>
  )
}
export function DirectorWorkspace({
  initialMission,
  leave,
  arrange,
}: {
  leave: () => void
  initialMission?: string
  arrange?: () => void
}) {
  const d = useDirector(initialMission)
  const tx = useText()
  const { data, caps } = useSession()
  const { mission, state, patch, source, write } = d
  const fail = useDesk((s) => s.failure)
  const back = useRef<HTMLButtonElement>(null)
  useMissionAddress(state.id)
  useNavigation(d, leave)
  useEffect(() => {
    back.current?.focus({ preventScroll: true })
  }, [])
  const drafting =
    caps.sequence &&
    data.revision.document.clips.length > 0 &&
    !state.id &&
    !state.review &&
    !state.large
  const history = !!d.latest && working(d.latest)
  return (
    <section
      className="da-workspace"
      aria-label={tx('daName')}
      data-large={state.large}
    >
      <header className="da-header">
        <div className="da-heading">
          <Button
            ref={back}
            variant="ghost"
            size="icon-sm"
            aria-label={tx('daClose')}
            title={tx('daClose')}
            disabled={write.isPending}
            onClick={leave}
          >
            <ArrowLeft />
          </Button>
          <span className="da-mark">
            <Sparkles />
          </span>
          <div>
            <strong>{tx('daName')}</strong>
            <small title={data.project.title}>
              {data.project.title} ·{' '}
              {tx('vLabel', { n: (source ?? data.revision).number })}
            </small>
          </div>
        </div>
        {drafting ? <SequenceSwitch d={d} /> : <Steps d={d} />}
        <div className="da-actions">
          <Button
            variant="ghost"
            size="sm"
            disabled={write.isPending}
            aria-label={tx('daLog')}
            className="da-log-button"
            data-running={history}
            onClick={() => patch({ history: true })}
          >
            <History />
            <span>{tx('daLog')}</span>
          </Button>
          {state.id && (
            <Button
              variant="outline"
              size="sm"
              aria-label={tx('daNew')}
              disabled={write.isPending}
              onClick={d.compose}
            >
              <Plus />
              <span>{tx('daNew')}</span>
            </Button>
          )}
        </div>
      </header>
      {state.history && <Log d={d} />}
      <Fallback d={d}>
        {d.stale && <output className="da-old">{tx('daPast')}</output>}
        {state.screen &&
        !state.review &&
        mission?.kind === 'batch' &&
        state.exam ? (
          <ReviewDesk d={d} m={mission} exam={state.exam} />
        ) : drafting && state.scope.arc ? (
          <SequenceDesk d={d} />
        ) : (
          <div className="da-desk">
            <ReviewMonitor d={d}>
              <DirectorMonitor d={d} />
            </ReviewMonitor>
            <aside
              className="da-panel"
              hidden={state.large}
              aria-busy={write.isPending}
            >
              <Problem
                reason={write.error ?? fail ?? d.query.error}
                dismiss={d.dismiss}
              />
              {state.review ? (
                <DirectorApproval key={state.review.request} d={d} />
              ) : mission ? (
                mission.kind === 'plan' && mission.proposal ? (
                  <DirectorProposal d={d} m={mission} />
                ) : (
                  <DirectorResults d={d} m={mission} />
                )
              ) : null}
              {!state.id && !state.review && (
                <DirectorBrief d={d} arrange={arrange} leave={leave} />
              )}
            </aside>
          </div>
        )}
      </Fallback>
    </section>
  )
}
