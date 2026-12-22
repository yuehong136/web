import { useContext, useState } from 'react'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { useTrialLocation } from '@/pages/creative/trial-location'
import { BookOpen, Layers, ShieldCheck, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
  COMPOSER_PILL_ON,
} from '@/components/patterns/chat/composer-pill'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { ChoiceRow, applyChoice } from '@/components/skill-use/choice-row'
import { MethodPicker, fromUse } from '@/components/skill-use/method-picker'
import { MethodSet } from '@/components/skill-use/method-readable'
import {
  methodIssue,
  useMethodOptions,
  useMethodOwner,
  type Choice,
  useDisclosure,
  useSkillText,
} from '@/components/skill-use/model'
import type { ChatMessage } from '../types'
import { resolveHomeModelIdentity } from '../utils/model-identity'
import {
  HomeMethodsContext,
  type MethodSession,
} from '../hooks/use-home-methods'

const Proof = lazyPanel(async () => ({
  default: (await import('@/pages/creative/skill-proof')).SkillProof,
}))

const QuickTrial = lazyPanel(async () => ({
  default: (await import('@/pages/creative/quick-trial')).QuickTrial,
}))

export function HomeTrialReturn() {
  const { origin, remember } = useTrialLocation()
  const [visible, show] = useState(false)
  const tx = useSkillText()
  if (!origin) return null
  return (
    <div className="flex flex-wrap items-center gap-space-xs px-space-sm">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => show(true)}
      >
        <Layers />
        {tx('trialStatus')}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-label={tx('dismiss')}
        onClick={() => remember()}
      >
        <X />
      </Button>
      {visible && (
        <QuickTrial
          initial={origin}
          choices={[]}
          goal=""
          close={() => show(false)}
        />
      )}
    </div>
  )
}

function NewTrial({ desk }: { desk: MethodSession }) {
  const { remember } = useTrialLocation()
  const p = desk.panel
  if (p?.kind !== 'project') return null
  return (
    <QuickTrial
      choices={p.choices}
      goal={p.goal}
      close={desk.close}
      remember={remember}
    />
  )
}
export function MethodPill({
  desk,
  disabled,
}: {
  desk: MethodSession
  disabled: boolean
}) {
  const { data } = useMethodOptions()
  const tx = useSkillText()
  if (!data?.enabled) return null
  const active = desk.choices.length > 0 || desk.panel?.kind === 'pick'
  return (
    <button
      type="button"
      className={`${COMPOSER_PILL} ${active ? COMPOSER_PILL_ON : COMPOSER_PILL_IDLE} sm:px-space-sm`}
      aria-label={tx('open')}
      title={tx('open')}
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={() => desk.open({ kind: 'pick' })}
    >
      <BookOpen aria-hidden />
      <span className="hidden sm:inline">{tx('short')}</span>
    </button>
  )
}

export function ChosenMethods({
  desk,
  disabled,
}: {
  desk: MethodSession
  disabled: boolean
}) {
  const tx = useSkillText()
  const { data } = useMethodOptions()
  const { choices, select, open, project, goal } = desk
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-space-xs px-space-sm pt-space-sm">
      <ChoiceRow
        uses={choices.map((c) => c.use)}
        names={choices.map((c) => c.name)}
        disabled={disabled}
        edit={(initial) => open({ kind: 'pick', initial: fromUse(initial) })}
        remove={(i) => select((old) => old.filter((_, j) => j !== i))}
      />
      {data?.studio && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => project(choices, goal)}
        >
          <Layers />
          {tx('project')}
        </Button>
      )}
      {desk.blocked && (
        <span className="w-full text-xs text-warning-fg">{tx('chatOnly')}</span>
      )}
    </div>
  )
}

export function MethodStamp({ message: m }: { message: ChatMessage }) {
  const desk = useContext(HomeMethodsContext)
  const tx = useSkillText()
  const { data } = useMethodOptions()
  const choices = m.methods ?? []
  const owner = useMethodOwner()
  const [opened, inspect] = useState<Choice['use']>()
  const active =
    owner && data?.enabled && choices.find((item) => item.use === opened)
  return (
    <div className="mt-space-xs flex max-w-full flex-wrap items-center gap-space-xs text-xs">
      <ChoiceRow
        uses={choices.map((c) => c.use)}
        names={choices.map((c) => c.name)}
        edit={data?.enabled ? inspect : undefined}
      />
      {active && (
        <Proof
          key={owner + active.use.pin.digest}
          choice={active}
          confirmed={!!m.methodReceipt}
          close={() => inspect(undefined)}
        />
      )}
      <span
        className="inline-flex items-center gap-space-xs"
        title={m.methodReceipt ?? undefined}
      >
        {m.methodReceipt && (
          <ShieldCheck className="size-icon-sm" aria-hidden />
        )}
        {tx(m.methodReceipt ? 'sent' : 'unverified')}
      </span>
      {data?.studio && desk && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => desk.project(choices, m.content)}
        >
          <Layers />
          {tx('project')}
        </Button>
      )}
    </div>
  )
}

function Review({ desk, submit }: { desk: MethodSession; submit: () => void }) {
  const tx = useSkillText()
  const { t } = useTranslation()
  const { myLLMs } = useFetchMyLLMs()
  const selection = desk.choices.map((c) => c.use)
  const q = useDisclosure('agent', selection)
  const { panel: p, goal, model, blocked } = desk
  if (p?.kind !== 'review') return null
  const matched =
    !blocked &&
    p.model === model &&
    p.goal === goal &&
    p.choices === desk.choices
  const identity = resolveHomeModelIdentity(myLLMs ?? {}, model)
  const problem = !model
    ? t('home.input.selectModelFirst')
    : blocked
      ? tx('chatOnly')
      : !matched
        ? tx('changed')
        : q.error
          ? tx(methodIssue(q.error))
          : null
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) desk.close()
      }}
    >
      <DialogContent modal size="lg">
        <DialogHeader>
          <DialogTitle>{tx('reviewSend')}</DialogTitle>
          <DialogDescription>{tx('turn')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex min-h-0 flex-col gap-space-md overflow-auto text-sm">
          {problem ? (
            <div role="alert">{problem}</div>
          ) : (
            <>
              <strong className="[overflow-wrap:anywhere]">
                {[identity.provider, identity.label]
                  .filter(Boolean)
                  .join(' · ')}
              </strong>
              <p
                dir="auto"
                className="[overflow-wrap:anywhere] whitespace-pre-wrap"
              >
                {goal.trim()}
              </p>
              {q.data ? (
                <MethodSet
                  expanded
                  values={q.data.map((x) => x.context)}
                  uses={selection}
                />
              ) : (
                <output>{tx('busy')}</output>
              )}
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={desk.close}>
            {tx('cancel')}
          </Button>
          <Button
            type="button"
            disabled={
              !!problem ||
              !q.data ||
              q.isFetching ||
              !selection.length ||
              !goal.trim()
            }
            onClick={submit}
          >
            {tx('send')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function HomeMethodPanel({
  desk,
  submit,
}: {
  desk: MethodSession
  submit: () => void
}) {
  const { data, error, isPending } = useMethodOptions()
  const tx = useSkillText()
  const { choices, select, panel: p, close, project, goal } = desk
  if (!p) return null
  if (!data?.enabled || error || (!data.activation && p.kind !== 'pick'))
    return (
      <Dialog
        open
        onOpenChange={(v) => {
          if (!v) close()
        }}
      >
        <DialogContent modal size="sm">
          <DialogHeader>
            <DialogTitle>{tx('open')}</DialogTitle>
            <DialogDescription>
              {tx(isPending ? 'busy' : error ? 'failed' : 'gone')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={close}>
              {tx('close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  if (p.kind === 'review') return <Review desk={desk} submit={submit} />
  if (p.kind === 'project') return <NewTrial desk={desk} />
  return (
    <MethodPicker
      host="agent"
      options={data}
      goal={goal}
      uses={choices.map((c) => c.use)}
      initial={p.initial}
      onClose={close}
      onProject={(choice) => project(applyChoice(choices, choice), goal)}
      onApply={(choice) => {
        select(applyChoice(choices, choice))
        close()
      }}
    />
  )
}
