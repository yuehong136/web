import { useEffect, useId, useState } from 'react'
import { LockKeyhole, LoaderCircle } from 'lucide-react'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { type Shoot } from '@/api/creative-shoots'
import { useText, Problem, dateTime } from './common'
import { letter, money } from './direction'
import { useSetup } from './shoot-store'
import { tc, seconds } from './take-strip'
import type { Intent, ShootActions } from './use-shoots'
import { Poster } from './media'
import { useSession } from './session'

export const operationLabel = {
  frame: 'takeLocalFrame',
  camera: 'takeMove',
  motion: 'takeMotion',
  layout: 'takeLayout',
  edit: 'takeImage',
  ideas: 'takeIdeas',
} as const

export function Cost({ cost }: { cost: Shoot['scope']['cost'] }) {
  const tx = useText()
  const amount = money(cost.currency, cost.amount_micros)
  if (cost.basis === 'local') return tx('takeLocal')
  if (amount) return tx('takeEstimated', { amount })
  return tx(cost.basis === 'metered' ? 'takeMetered' : 'takeUnknown')
}

export function TakeApproval({
  intent,
  actions,
}: {
  intent: Intent
  actions: ShootActions
}) {
  const tx = useText(),
    uid = useId()
  const session = useSession()
  const target = useSetup((s) => s.source)
  const { offer, direction: d } = intent
  const { scope } = offer
  const {
    provider,
    instance,
    model,
    cost,
    seconds: generated,
    size,
    selected_pixels: selected,
    action,
  } = scope
  const ideas = action === 'ideas',
    motion = action === 'motion'
  const [consent, check] = useState(false)
  const [repeat, ack] = useState(false)
  const [expired, expire] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(
      () => expire(true),
      Math.max(0, Date.parse(offer.expires_at) - Date.now()),
    )
    return () => window.clearTimeout(t)
  }, [offer.expires_at])
  const n = cost.calls
  const flags = {
    accept_metered: consent && cost.basis !== 'unknown',
    accept_unknown: consent && cost.basis === 'unknown',
    acknowledge_previous: repeat,
  }
  const ready = consent && (!scope.previous_unknown || repeat) && !expired
  const brief = ideas
    ? tx('takeOnlyWords')
    : motion
      ? tx('takeMovieInputs', {
          n: d.reference_ids.length + 1 + Number(!!(d.last_id || d.use_last)),
        })
      : tx('takeEditInputs', { n: d.reference_ids.length })
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) actions.close()
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{tx(ideas ? 'takeQuoteIdea' : 'takeQuote')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-form cs-take-approval">
          <section className="cs-consent-summary">
            {target.asset && !ideas && (
              <div>
                <Poster space={session} asset={target.asset} />
              </div>
            )}
            <div>
              <strong>
                {tx(operationLabel[action])} · {target.name}
              </strong>
              <p>
                {tx('vLabel', { n: scope.number })} ·{' '}
                {scope.track === 'board'
                  ? tx('board')
                  : tx('takeRange', {
                      a: tc(scope.start),
                      b: tc(scope.start + d.end - d.start - 1),
                      n: d.end - d.start,
                    })}
              </p>
              {scope.track === 'v1' && !ideas && !d.first_id && (
                <p>
                  {tx('takeVideoFrame')} · {tc(scope.start + d.frame - d.start)}
                </p>
              )}
            </div>
          </section>
          <dl>
            <dt>{tx('model')}</dt>
            <dd>
              {provider && <ProviderLogo provider={provider} size="xs" />}{' '}
              <span>
                {model} · {instance}
              </span>
            </dd>
            <dt>{tx('takeScopeLine')}</dt>
            <dd>
              {tx(n === 1 ? 'takeOneCall' : 'takeCallCount', { n })}
              {!ideas && <> · {motion ? d.resolution : size.join(' × ')}</>}
            </dd>
            {!!selected && (
              <>
                <dt>{tx('takeMode')}</dt>
                <dd>{tx('takeSelection', { n: selected })}</dd>
              </>
            )}
            <dt>{tx('takeVisible')}</dt>
            <dd>
              {brief}
              {!motion &&
                d.marks.length > 0 &&
                ' ' + tx('takeEditMarks', { n: d.marks.length })}
              {!!d.text_id && ' ' + tx('takeCaptionPrivate')}
            </dd>
            {motion && (
              <>
                <dt>{tx('takeRecord')}</dt>
                <dd>
                  {tx('takeVideoTiming', {
                    s: generated,
                    d: seconds(d.end - d.start),
                  })}
                  {d.mode === 'mask' && ' ' + tx('takeMaskMovie')}
                </dd>
              </>
            )}
          </dl>
          <div className="cs-take-prompts">
            {d.variants.map((v, i) => (
              <p key={i}>
                <b>{letter(i)}</b>
                <span>{v.prompt}</span>
              </p>
            ))}
          </div>
          <div>
            <div className="cs-line">
              <strong>
                <Cost cost={cost} />
              </strong>
              {cost.source && (
                <small>
                  {cost.source.startsWith('ark_')
                    ? tx('takePriceArk')
                    : cost.source}
                </small>
              )}
            </div>
            <small>{tx('takeBillHint')}</small>
          </div>
          <Label className="cs-check" htmlFor={uid + '-charge'}>
            <Checkbox
              id={uid + '-charge'}
              checked={consent}
              onCheckedChange={check}
              disabled={actions.busy}
            />
            {tx(
              cost.basis === 'unknown' ? 'takeAgreeUnknown' : 'takeAgreeMeter',
            )}
          </Label>
          {scope.previous_unknown && (
            <Label className="cs-check" htmlFor={uid + '-again'}>
              <Checkbox
                id={uid + '-again'}
                checked={repeat}
                onCheckedChange={ack}
                disabled={actions.busy}
              />
              {tx('takeAgain')}
            </Label>
          )}
          <small>
            {tx('takeSafe')}{' '}
            {tx('takeExpiry', { when: dateTime(offer.expires_at) })}
          </small>
          <Problem reason={expired ? 'plan_expired' : actions.error} />
        </DialogBody>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={actions.busy}
            onClick={actions.close}
          >
            {tx('cancel')}
          </Button>
          <Button
            disabled={!ready || actions.busy}
            onClick={() => actions.approve(intent, flags)}
          >
            {actions.busy ? (
              <LoaderCircle className="animate-spin" />
            ) : (
              <LockKeyhole />
            )}
            {tx(n === 1 ? 'takeAcceptOne' : 'takeAccept', { n })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
