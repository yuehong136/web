import { useState } from 'react'
import { ShieldCheck, Sparkles } from 'lucide-react'
import type { ActingCue } from '@/api/creative-stage'
import type { AskedTakes } from '@/api/creative-takes'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Textarea } from '@/components/ui/textarea'
import { getCurrentLanguage } from '@/locales/i18n'
import { Problem, useText } from '@/pages/creative/common'
import { useSession } from '@/pages/creative/session'
import { possible } from '@/pages/creative/stage/direction'
import { CueFields, CueHint } from '@/pages/creative/stage/director-cue'
import { GuideSelection } from '@/pages/creative/stage/guide-selection'
import { landed } from '@/pages/creative/stage/motion-ops'
import {
  chosenModel,
  ModelMenu,
  modelName,
  usePlanners,
} from '@/pages/creative/stage/planners'
import {
  SkillConsent,
  useSkillConsent,
} from '@/pages/creative/stage/skill-consent'
import { moveChoices, sampleChoices } from '@/pages/creative/stage/takes'
import {
  BodyFields,
  OrderState,
  type Order,
} from '@/pages/creative/stage/takes-order'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Submit } from '@/pages/creative/stage/use-submission'

// One sentence and one paid call. Nothing is sent before the director confirms it.
export function AskTakes({
  s,
  order,
  submit,
}: {
  s: Stage
  order: Order
  submit: Submit
}) {
  const tx = useText()
  const { caps } = useSession()
  const planners = usePlanners()
  const [cue, pin] = useState<ActingCue>()
  const [intended, confirm] = useState<AskedTakes | null>(null)
  const { brief, revise } = s
  const models = planners.data?.items ?? []
  const model = chosenModel(models, brief.model)
  const walks = sampleChoices(s.current, s.config?.locomotion)
  const sampled = cue ? walks.includes(cue.action) : !!walks.length
  const intent = sampled ? order.from : 'sequence'
  const goal = (brief.takes ?? '').trim()
  const base = order.place(intent)
  const skills = possible(order.methods, brief.methods)
  const [first, ...others] = skills.map((c) => c.pin)
  const body: AskedTakes | null =
    base && model && goal && first
      ? {
          ...base,
          pin: first,
          alternatives: others,
          model_id: model.id,
          goal,
          language: getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
          ...(cue ? { cue } : {}),
          confirm_one_call: true,
        }
      : null
  const identical = !!body && JSON.stringify(intended) === JSON.stringify(body)
  const reading = useSkillConsent(
    intended
      ? [intended.pin, ...intended.alternatives].map((pin) => ({
          pin,
          files: [],
          implicit: false,
        }))
      : [],
  )
  const consent = identical && reading.ready
  const retry = body && submit.same({ kind: 'takes', body })
  const down = landed(s.current.contacts?.floor)
  if (!models.length || !caps.planner)
    return (
      <>
        <p>{tx('noPlanner')}</p>
        <Problem reason={planners.error} />
        <Button
          size="sm"
          variant="outline"
          loading={planners.isFetching}
          onClick={() => void planners.refetch()}
        >
          {tx('retry')}
        </Button>
      </>
    )
  return (
    <>
      <p className="pg-help">{tx('pgTakesAskInfo')}</p>
      <div className="pg-brief">
        <Textarea
          aria-label={tx('pgTakesGoal')}
          value={brief.takes ?? ''}
          maxLength={1800}
          rows={3}
          placeholder={tx('pgTakesExample')}
          onChange={(e) => revise({ takes: e.target.value })}
        />
        <ModelMenu
          models={models}
          value={model}
          change={(id) => revise({ model: id })}
        />
      </div>
      <div className="pg-setting">
        <CueFields
          frames={s.frames}
          cue={cue}
          items={intent === 'locomotion' ? walks : moveChoices(s.current)}
          revise={pin}
        />
        <BodyFields order={order} intent={intent} sampled={sampled} />
      </div>
      {order.steps === 'source' && (
        <p className="pg-help">
          {tx('pgTakesKeepFeet')}
          {down !== undefined &&
            ` ${tx('pgTakesStops', { n: down })} ${tx('pgTakesSooner')}`}
        </p>
      )}
      <OrderState s={s} order={order} submit={submit} />
      <GuideSelection
        s={s}
        options={order.methods}
        skills={skills}
        selected={brief.methods}
        change={(methods) => revise({ methods })}
      />
      <Button
        size="sm"
        disabled={!body || submit.pending}
        loading={submit.pending}
        onClick={() => {
          s.pause()
          confirm(body)
        }}
      >
        <Sparkles />
        {tx(retry ? 'pgRetrySame' : 'pgTakesAskMake')}
      </Button>
      <p className="pg-help">{tx('pgTakesCost')}</p>
      {intended && (
        <ConfirmDialog
          open
          title={tx('pgTakesReview')}
          description={tx('pgTakesCall', { model: modelName(model) })}
          onOpenChange={(open) => {
            if (!open) confirm(null)
          }}
          pending={submit.pending}
          confirmDisabled={!consent}
          confirmLabel={tx(retry ? 'pgRetrySame' : 'sendOnce')}
          onConfirm={() => {
            if (!consent || submit.pending) return
            submit.send({ kind: 'takes', body: intended })
            confirm(null)
          }}
        >
          <div className="pg-terms">
            <strong>{tx('pgTakesOnce')}</strong>
            <blockquote>{intended.goal}</blockquote>
            {intended.cue && <CueHint cue={intended.cue} />}
            <p>
              {tx(
                intended.feet === 'source'
                  ? 'pgTakesFixedSource'
                  : 'pgTakesFixedNew',
              )}
            </p>
            <p>{tx('pgCallSkill')}</p>
            {identical ? (
              <SkillConsent of={reading} />
            ) : (
              <p role="alert">{tx('pgBreak')}</p>
            )}
            <p>{tx('pgTakesCharge', { n: planners.data!.max_output })}</p>
            <div className="pg-row">
              <ShieldCheck className="size-icon-sm" />
              <span>{tx('pgPrivate')}</span>
            </div>
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}
