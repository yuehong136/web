import { useState } from 'react'
import {
  Check,
  Clapperboard,
  Play,
  SplitSquareHorizontal,
  ScanSearch,
  Undo2,
} from 'lucide-react'
import type { Receipt } from '@/api/creative-jobs'
import { Button } from '@/components/ui/button'
import { useSession } from '@/pages/creative/session'
import { useText } from '@/pages/creative/common'
import { keyed, at } from '@/pages/creative/stage/curves'
import { display, laneName } from '@/pages/creative/stage/axes'
import { AnchorReport } from '@/pages/creative/stage/contact-editor'
import { landed } from '@/pages/creative/stage/motion-ops'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { PickupReview } from '@/pages/creative/stage/pickup-review'
import { StashCandidate } from '@/pages/creative/stage/motion-shelf'
import { verifyDirection } from '@/pages/creative/stage/direction'

export function Candidate({ s, job }: { s: Stage; job: Receipt }) {
  const tx = useText(),
    { data } = useSession()
  const [changed, reject] = useState(false)
  const [checking, wait] = useState(false)
  const m = job.motion,
    d = job.directive,
    patch = m?.patch
  if (!patch) return null
  const allowed = data.revision.id === job.revision_id && !s.locked
  const active = s.active?.job.id === job.id ? s.active : null
  const keys = keyed(patch.tracks)
  const w = patch.window
  const down = m.intent === 'retime' ? undefined : landed(patch.contacts?.floor)
  const check = async () => {
    wait(true)
    try {
      const draft = await verifyDirection(
        job,
        s.current,
        s.id,
        data.revision.id,
      )
      reject(!draft)
      if (!draft) return
      s.preview({ id: s.id, job, basis: s.current, draft })
      s.track(keys[0])
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="pg-synopsis">
        {d && (
          <div>
            {tx('pgAgentStep')} · <strong>{d.skill}</strong> v{d.version}
          </div>
        )}
        <p>{patch.note}</p>
        {d?.generator && (
          <div className="pg-model-proof">
            <strong>{d.generator.name}</strong>
            <code>
              {tx('pgGaitSummary', {
                n: d.generator.steps,
                samples: d.generator.samples,
                frames: d.generator.frames,
              })}
            </code>
            <small>
              {tx('pgMotionSeed', { n: d.generator.seed })} ·{' '}
              {d.generator.digest.slice(0, 10)}
            </small>
            {!!d.generator.limited.length && (
              <span>
                {tx('pgMappingLimits', { n: d.generator.limited.length })}
              </span>
            )}
          </div>
        )}
        {down !== undefined && <p>{tx('pgTakesStops', { n: down })}</p>}
        {patch.contacts?.grasp &&
          patch.contacts.grasp.start !== patch.contacts.grasp.end && (
            <code>
              {m.intent === 'retime' && s.current.contacts?.grasp
                ? tx('pgGripShift', {
                    from: s.current.contacts.grasp.touch,
                    to: patch.contacts.grasp.touch,
                  })
                : tx('pgTouchAt', {
                    from: patch.contacts.grasp.touch,
                    to: patch.contacts.grasp.lift,
                  })}
            </code>
          )}
        {patch.fit && (
          <p className="pg-help">
            {tx(patch.fit.under ? 'pgDollyAdjusted' : 'pgDollyExact', {
              n: patch.fit.frames,
              k: patch.fit.under,
              cm: patch.fit.lift_cm,
            })}
          </p>
        )}
      </div>
      {active && <AnchorReport s={s} />}
      {!active ? (
        allowed ? (
          <Button
            size="sm"
            disabled={!!s.active}
            loading={checking}
            onClick={() => void check()}
          >
            <Play />
            {tx('pgEnter')}
          </Button>
        ) : null
      ) : (
        <>
          <div className="pg-row pg-offer">
            <Button
              size="sm"
              variant={s.compare && !s.detail ? 'secondary' : 'outline'}
              aria-pressed={s.compare && !s.detail}
              onClick={() => s.pair(!!s.detail || !s.compare)}
            >
              <SplitSquareHorizontal />
              {tx('pgCompare')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => s.preview(null)}>
              <Undo2 />
              {tx('pgDiscard')}
            </Button>
          </div>
          {patch.scope === 'action' && (
            <Button
              size="sm"
              variant={s.detail ? 'secondary' : 'outline'}
              aria-pressed={!!s.detail}
              onClick={() => s.pair(s.detail ? false : 'detail')}
            >
              <ScanSearch />
              {tx('pgLoupe')}
            </Button>
          )}
          {w && <PickupReview s={s} span={w} tracks={patch.tracks} />}
          <div className="pg-stack">
            {patch.scope === 'action' && <StashCandidate s={s} />}
            {d && d.tool !== 'draft_motion' && (
              <Button size="sm" onClick={() => s.choose(null)}>
                <Clapperboard />
                {tx('pgDoRender')}
              </Button>
            )}
            <Button
              size="sm"
              disabled={s.locked}
              variant={d && d.tool !== 'draft_motion' ? 'outline' : 'default'}
              onClick={() => s.apply(active.draft)}
            >
              <Check />
              {tx('pgApply')}
            </Button>
          </div>
        </>
      )}
      {(!allowed || changed) && (
        <output className="pg-help">{tx('pgChanged')}</output>
      )}
      <details className="pg-details" open={!!active}>
        <summary>
          {tx('pgControlsTouched', { n: keys.length })} ·{' '}
          {w ? tx('pgSpan', { start: w.start, end: w.end - 1 }) : tx('pgWhole')}
        </summary>
        <div className="pg-deltas">
          {keys.map((c) => {
            const list = patch.tracks[c]!
            if (!active)
              return (
                <div className="pg-row" key={c}>
                  {tx(laneName(c))}
                  <span className="pg-push" />
                  <code>◆ {list.length}</code>
                </div>
              )
            const now = s.frame
            return (
              <button
                key={c}
                className="pg-row"
                type="button"
                aria-pressed={s.lane === c}
                onClick={() => {
                  s.track(c)
                  s.seek(
                    list.find((k) => k.frame > now)?.frame ?? list[0].frame,
                  )
                }}
              >
                <span>{tx(laneName(c))}</span>
                <span className="pg-push" />
                <code>
                  {display(c, at(s.current, c, now))} →{' '}
                  {display(c, at(active.draft, c, now))}
                </code>
              </button>
            )
          })}
        </div>
      </details>
      {active && <p className="pg-help">{tx('pgDecide')}</p>}
    </>
  )
}

export function ReturnToDecision({ s }: { s: Stage }) {
  const tx = useText()
  const id = s.duo?.group ?? s.active?.job.id
  if (!id) return null
  return (
    <div className="pg-row pg-offer">
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          s.choose(id)
          s.visit('pgWork')
        }}
      >
        {tx(s.duo ? 'pgTakes' : 'pgProposal')}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => s.preview(null)}>
        <Undo2 />
        {tx('pgDiscard')}
      </Button>
    </div>
  )
}
