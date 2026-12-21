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
import type { Direction, Shoot } from '@/api/creative-shoots'
import { MarkPaths } from '@/pages/images/edit-overlay'
import { useText, Problem, dateTime } from './common'
import { letter, money } from './direction'
import { useSetup } from './shoot-store'
import { tc, seconds } from './take-strip'
import type { Intent, ShootActions } from './use-shoots'
import { Poster } from './media'
import { useSession } from './session'
import { Still } from './take-sources'

import { toolLabels, stampedLabel } from './skill-model'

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

export function RateSource({ value }: { value: string }) {
  const tx = useText()
  if (value.startsWith('ark_')) return tx('takePriceArk')
  if (value === 'litellm') return 'LiteLLM'
  if (value === 'custom') return tx('takeCostLocal')
  return value
}

// Freeze the approved frame and vector paths. The media poster of a source
// video can show a completely different frame from the one being disclosed.
function Inputs({ d }: { d: Direction }) {
  const tx = useText()
  const space = useSession()
  const [width, height] = useSetup((s) => s.source.size)
  const pair = d.last_id || d.use_last
  const images = [
    {
      id: d.first_id,
      frame: d.frame,
      label: tx(d.action === 'motion' ? 'takeStart' : 'takeVideoFrame'),
    },
    ...(pair
      ? [{ id: d.last_id, frame: d.end - 1, label: tx('takeFinish') }]
      : []),
    ...d.reference_ids.map((id, i) => ({
      id,
      frame: -1,
      label: tx('takeReferences') + ' ' + (i + 1),
    })),
  ]
  return (
    <fieldset className="cs-consent-inputs" aria-label={tx('takeScopePreview')}>
      {images.map(({ id, frame, label }, i) => {
        const asset = space.library.get(id ?? '')
        return (
          <figure
            key={i}
            title={asset?.name ?? label}
            style={
              frame >= 0 && !!id && width < height
                ? { flexBasis: (7 * width) / height + 'rem' }
                : undefined
            }
          >
            <div
              data-fit={frame >= 0 && !!id}
              style={
                frame >= 0 && !!id ? { aspectRatio: width / height } : undefined
              }
            >
              {asset ? (
                <Poster space={space} asset={asset} />
              ) : frame >= 0 && !id ? (
                <Still frame={frame} />
              ) : null}
              {!i && d.action === 'edit' && d.marks.length > 0 && (
                <svg viewBox={'0 0 ' + width + ' ' + height} aria-hidden="true">
                  <MarkPaths
                    size={{ width, height }}
                    strict={d.mode === 'mask'}
                    display={110}
                    marks={d.marks}
                  />
                </svg>
              )}
            </div>
            {images.length > 1 && <figcaption>{label}</figcaption>}
          </figure>
        )
      })}
    </fieldset>
  )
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
      : tx(scope.track === 'board' ? 'takeEditBase' : 'takeEditStill')
  const many = !!(d.last_id || d.use_last || d.reference_ids.length)
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) actions.close()
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>
            {tx(
              scope.skill?.tool === 'choreo/1'
                ? 'skPath'
                : ideas
                  ? 'takeQuoteIdea'
                  : 'takeQuote',
            )}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-form cs-take-approval">
          <section className="cs-consent-summary" data-many={many}>
            {!ideas && <Inputs d={d} />}
            <div>
              <strong>
                {tx(
                  scope.skill
                    ? toolLabels[scope.skill.tool]
                    : operationLabel[action],
                )}{' '}
                · {target.name}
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
            {scope.skill && (
              <>
                <dt>{tx('skSkills')}</dt>
                <dd>
                  {tx('skRun', {
                    name: scope.skill.title ?? tx(stampedLabel(scope.skill)),
                    version: scope.skill.number,
                  })}
                </dd>
              </>
            )}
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
                !!d.reference_ids.length &&
                ' ' + tx('takeEditInputs', { n: d.reference_ids.length })}
              {!motion &&
                d.marks.length > 0 &&
                ' ' + tx(d.mode === 'mask' ? 'takeEditMask' : 'takeEditMarks')}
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
                  {d.mode === 'mask' && ' ' + tx('takeLocalMask')}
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
            {d.marks.map((m, i) =>
              m.kind !== 'erase' && m.note.trim() ? (
                <p key={'m' + i}>
                  <b>{tx('takeMarkNo', { n: i + 1 })}</b>
                  <span>{m.note}</span>
                </p>
              ) : null,
            )}
          </div>
          <div>
            <div className="cs-line">
              <strong>
                <Cost cost={cost} />
              </strong>
              {cost.source && (
                <small>
                  <RateSource value={cost.source} />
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
