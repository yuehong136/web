import { useId, useMemo, useState } from 'react'
import {
  Check,
  ChevronRight,
  CirclePause,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import type { Offer, SceneRun, Selection } from '@/api/creative-runs'
import { useDesk, useSession } from './session'
import { isDirty } from './desk'
import { money } from './direction'
import {
  makeBatch,
  modeTitles,
  targetList,
  titleOf,
  type Target,
} from './scene-work'
import { Problem, Tool, useText } from './common'
import { ScenePoster, ordinal } from './scene-index'
import { secs } from './cue-strip'
import { ContextText } from './scene-request'
import type { Tree } from './scene-tree'

function TextShared({ target, spec }: { target: Target; spec: Selection }) {
  const tx = useText(),
    { store } = useSession()
  const book = store.getState().base.document.book
  if (spec.mode !== 'script') return null
  return (
    <details>
      <summary>{tx('runInfo')}</summary>
      <div>
        {spec.fields.includes('notes') && target.block.scene?.note && (
          <p>{target.block.scene.note}</p>
        )}
        {target.block.items.map(({ clip, shot }, i) => (
          <div key={clip.id}>
            <strong>
              {ordinal(i)} · {shot.title} ·{' '}
              {tx('lineDuration', { n: Number((clip.frames / 24).toFixed(3)) })}
            </strong>
            {clip.locked && <p>{tx('runLocked')}</p>}
            {spec.fields.includes('notes') && shot.note && <p>{shot.note}</p>}
            {spec.fields.includes('roles') &&
              clip.script?.pins.map((pin) => {
                const look = book?.roles
                  .find((r) => r.id === pin.role_id)
                  ?.versions.find((v) => v.id === pin.version_id)
                return look ? (
                  <p key={pin.role_id}>
                    {[look.name, look.note, pin.exception]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                ) : null
              })}
            {spec.fields.includes('dialogue') &&
              clip.script?.lines.map((line) => (
                <p key={line.id}>
                  {[
                    line.speaker,
                    line.text,
                    tx('lineDuration', { n: secs(line.end - line.start) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ))}
          </div>
        ))}
      </div>
    </details>
  )
}
type Props = {
  value: Offer | SceneRun
  tree: Tree
  pending: boolean
  stale: boolean
  error: unknown
  close: () => void
  approve: (count: number) => void
}
export function SceneApproval({
  value,
  tree,
  close,
  approve,
  pending,
  stale: changed,
  error,
}: Props) {
  const tx = useText(),
    id = useId()
  const { selection } = value
  const plan = 'plan' in value ? value.plan : value
  const { mode } = selection
  const paid = !!plan.model
  const base = useDesk((s) => s.base)
  const dirty = useDesk(isDirty)
  const [num, set] = useState(paid ? 1 : plan.steps.length)
  const [unknown, agree] = useState(false)
  const { first, max, count, now, later, cost } = makeBatch(plan, num)
  const byId = useMemo(
    () => new Map(targetList(tree, mode).map((t) => [t.id, t])),
    [mode, tree],
  )
  const stale =
    changed ||
    dirty ||
    base.id !== selection.revision_id ||
    !count ||
    now.some((step) => !byId.has(step.target_id))
  const change = (n: number) => {
    set(n)
    agree(false)
  }
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending) close()
      }}
    >
      <DialogContent
        modal
        size="lg"
        showCloseButton={!pending}
        closeOnOverlayClick={!pending}
      >
        <DialogHeader>
          <DialogTitle>{tx('runApproval')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-run-approval">
          <div className="cs-run-sum">
            <div>
              <small>
                {tx('runReviewFrom', { n: base.number })} ·{' '}
                {tx(modeTitles[mode])}
              </small>
              <strong>
                {paid
                  ? [plan.model, selection.voice].filter(Boolean).join(' · ')
                  : tx('runQuoteLocal')}
              </strong>
            </div>
            {paid && (
              <div>
                <small>{tx('runQuotePaid', { n: count })}</small>
                <strong>
                  {cost === null
                    ? tx('runUnpriced')
                    : tx('runEstimate', { amount: money('USD', cost)! })}
                </strong>
              </div>
            )}
          </div>
          {paid && (
            <>
              <ContextText mode={mode} fields={selection.fields} />
              {cost !== null && (
                <p>{tx(mode === 'script' ? 'runRateText' : 'runRateVoice')}</p>
              )}
            </>
          )}
          {max > 1 && (
            <div className="cs-run-batch">
              <strong>{tx('runPickBatch')}</strong>
              <Tool
                label={tx('runSingle')}
                disabled={count <= 1 || pending}
                onClick={() => change(1)}
              >
                <CirclePause />
              </Tool>
              <Tool
                label={tx('runLess')}
                disabled={count <= 1 || pending}
                onClick={() => change(count - 1)}
              >
                <Minus />
              </Tool>
              <output>{count}</output>
              <Tool
                label={tx('runPlus')}
                disabled={count >= max || pending}
                onClick={() => change(count + 1)}
              >
                <Plus />
              </Tool>
              <Button
                size="sm"
                variant="outline"
                disabled={count === max || pending}
                onClick={() => change(max)}
              >
                {tx('runApproveAll')} · {max}
              </Button>
            </div>
          )}
          {later > 0 && <p>{tx('runAfter', { n: later })}</p>}
          <ol className="cs-run-plan">
            {plan.steps.slice(first).map((s, i) => {
              const r = byId.get(s.target_id)
              const info = [
                r?.block.episode?.title,
                r?.cue
                  ? tx('runChars', { n: s.characters ?? 0 })
                  : tx('unitShots', { n: s.shots ?? 0 }),
                tx('lineDuration', { n: secs(s.samples) }),
              ]
              if (!r) return null
              return (
                <li data-now={i < count} key={s.target_id}>
                  <ScenePoster item={r.shot} />
                  <div>
                    <strong>{titleOf(r)}</strong>
                    <small>{info.filter(Boolean).join(' · ')}</small>
                    <TextShared target={r} spec={selection} />
                  </div>
                  <small>
                    {i >= count
                      ? tx('runLater')
                      : paid
                        ? tx('runDispatch')
                        : tx(s.cached ? 'runCache' : 'runFreshRender')}
                  </small>
                </li>
              )
            })}
          </ol>
          {paid && cost === null && (
            <Label className="cs-run-field" htmlFor={id}>
              <Checkbox
                id={id}
                disabled={pending}
                checked={unknown}
                onCheckedChange={agree}
              />
              {tx('runAcceptUnknown')}
            </Label>
          )}
          {paid && <p>{tx('runListing')}</p>}
          <Problem reason={error || (stale ? 'revision_changed' : null)} />
        </DialogBody>
        <DialogFooter>
          <Button
            size="sm"
            variant="outline"
            onClick={close}
            disabled={pending}
          >
            {tx('cancel')}
          </Button>
          <Button
            size="sm"
            onClick={() => approve(count)}
            disabled={stale || pending || (!unknown && paid && cost === null)}
          >
            {pending ? (
              <RefreshCw className="animate-spin" />
            ) : paid ? (
              <Check />
            ) : (
              <ChevronRight />
            )}
            {tx(paid ? 'runApprove' : 'runStart', { n: count })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
