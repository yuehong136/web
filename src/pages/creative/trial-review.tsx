import { useState, useEffect } from 'react'
import { ShieldCheck } from 'lucide-react'
import type {
  PlanOffer,
  ProjectBrief,
  Permission,
} from '@/api/creative-missions'
import { Button } from '@/components/ui/button'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { useSkillText } from '@/components/skill-use/model'
import { MethodSet } from '@/components/skill-use/method-readable'
import { useText, Problem } from './common'
import { getCurrentLanguage } from '@/locales/i18n'
import { grant, permitted } from './director-model'
import { Cost, Grant, blank } from './director-approval'

export type Offer = { brief: ProjectBrief; offer: PlanOffer; key: string }
export function TrialReview({
  input,
  submit,
  back,
  pending,
  error,
}: {
  input: Offer
  submit: (value: Permission) => void
  back: () => void
  pending: boolean
  error: unknown
}) {
  const { brief, offer } = input
  const tx = useSkillText(),
    text = useText()
  const [consent, allow] = useState(blank)
  const [now, tick] = useState(Date.now)
  const expires = offer.expires * 1000
  useEffect(() => {
    const id = window.setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const time = new Date(expires).toLocaleTimeString(getCurrentLanguage())
  const c = offer.context
  return (
    <>
      <DialogBody className="min-h-0 overflow-y-auto">
        <div className="mu-trial-stack">
          <div className="mu-slab">
            <strong>
              {offer.model
                ? [
                    offer.model.provider,
                    offer.model.instance,
                    offer.model.name,
                  ].join(' · ')
                : text('daLocal')}
            </strong>
            <small>
              {tx(brief.scope.arc?.auto_trial ? 'autoTrial' : 'requestBound')}
            </small>
            <ul>
              {c.slots.map((s) => (
                <li key={s.slot}>
                  {s.slot} · <bdi>{s.name}</bdi> ·{' '}
                  {tx(s.editable ? 'edit' : 'readOnly')}
                </li>
              ))}
            </ul>
            {brief.goal && (
              <p dir="auto" className="whitespace-pre-wrap">
                {brief.goal}
              </p>
            )}
          </div>
          {c.methods && brief.scope.methods && (
            <MethodSet values={c.methods} uses={brief.scope.methods.uses} />
          )}
          <details>
            <summary>{tx('inspect')}</summary>
            <div className="mu-read">
              <pre>{JSON.stringify({ goal: brief.goal, ...c }, null, 2)}</pre>
            </div>
          </details>
        </div>
      </DialogBody>
      <div className="mu-consent">
        <Problem reason={error} />
        <div className="mu-quote">
          <ShieldCheck aria-hidden />
          <Cost budget={offer.budget} />
          <small>
            {expires > now ? tx('quoted', { time }) : tx('expired')}
          </small>
        </div>
        <Grant offer={offer} value={consent} onChange={allow} />
      </div>
      <DialogFooter className="flex-wrap">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={back}
        >
          {text('daBack')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={pending || !!error || !permitted(offer, consent, now)}
          onClick={() => {
            if (permitted(offer, consent, Date.now()))
              submit(grant(offer, consent))
          }}
        >
          {pending
            ? tx('sending')
            : tx(brief.scope.arc?.auto_trial ? 'run' : 'plan')}
        </Button>
      </DialogFooter>
    </>
  )
}
