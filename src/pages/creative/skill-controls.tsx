import { useId, useState, type ReactNode } from 'react'
import {
  Archive,
  ArrowRight,
  ChevronRight,
  CopyPlus,
  Download,
  FlipHorizontal2,
  History,
  LoaderCircle,
  PencilLine,
  RotateCcw,
  SlidersHorizontal,
  StepBack,
  Telescope,
} from 'lucide-react'
import type {
  SkillCamera,
  SkillCard,
  SkillRecipe,
} from '@/api/creative-recipes'
import type { ShootModel } from '@/api/creative-shoots'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { dateTime, Problem, Tool, useText, type Label as Key } from './common'
import { useSetup, useTake } from './shoot-store'
import { useSession } from './session'
import { TakeFraming } from './take-framing'
import { downloadJson } from './download'
import { letter, type Subject } from './direction'
import { SkillEstimate } from './skill-estimate'
import { holdEdge } from './skill-timing'
import { seconds } from './take-strip'
import { ZoomGraph } from './skill-stage'
import {
  disclosure,
  outputLabel,
  initialKnobs,
  makeEdition,
  recordMove,
  supporting,
  toolLabels,
  type EditSkill,
  type Entry,
  type Knobs,
  type motionPreview,
  compatible,
} from './skill-model'
import { type Writes } from './use-skills'
import { type ShootActions } from './use-shoots'
import type { Aim } from './take-window'
import { FPS } from './timeline'

type Plan = ReturnType<typeof motionPreview>
export function SkillModel({
  value,
  models,
  pick,
}: {
  value?: string | null
  models: ShootModel[]
  pick: (id: string) => void
}) {
  const tx = useText()
  if (!models.length) return <p className="sk-alert">{tx('skNoRoutes')}</p>
  return (
    <Select value={value ?? ''} onValueChange={pick}>
      <SelectTrigger aria-label={tx('takeChooseModel')}>
        <SelectValue placeholder={tx('takeChooseModel')} />
      </SelectTrigger>
      <SelectContent>
        {models.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            <span className="cs-take-model" title={m.name + ' · ' + m.instance}>
              <ProviderLogo provider={m.provider} size="xs" />
              <span>{m.name}</span>
              <small>{m.instance}</small>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function HandOff({ keys, crop }: { keys: Aim[]; crop?: number }) {
  const { store } = useSession()
  const draft = useTake(),
    tx = useText()
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={keys.length < 2}
      onClick={() => {
        const s = draft.getState()
        draft.setState({
          operation: 'camera',
          keys,
          crop,
          skillUndo: { applied: keys, before: s.keys, crop: s.crop },
          playing: false,
        })
        store.setState({ crafting: false })
      }}
    >
      <SlidersHorizontal />
      {tx('skAsDraft')}
    </Button>
  )
}
function AdjustMove({
  knobs,
  change,
  plan,
  recipe,
}: {
  knobs: Knobs
  change: (p: Partial<Knobs>) => void
  plan: Plan
  recipe: SkillCamera
}) {
  const tx = useText()
  const source = useSetup((s) => s.source)
  const duration = useSetup((s) => s.range.end - s.range.start)
  const hold = holdEdge(recipe, knobs.reverse)
  return (
    <>
      <div className="cs-line">
        <small>
          {tx('skDuration', {
            frames: duration,
            secs: +(duration / FPS).toFixed(2),
          })}
        </small>
        <Tool
          label={tx('skRevert')}
          disabled={
            knobs.strength === 100 &&
            !knobs.mirror &&
            !knobs.reverse &&
            (knobs.crop ?? 500) === 500
          }
          onClick={() => change(initialKnobs(source, recipe))}
        >
          <RotateCcw />
        </Tool>
      </div>
      <TakeFraming
        crop={knobs.crop}
        keys={plan.keys}
        change={(crop) => change({ crop })}
      />
      <ZoomGraph keys={plan.keys} hold={hold} />
      {hold && (
        <div className="cs-line sk-protected">
          <small>
            {tx(hold.edge === 'start' ? 'skLockedIn' : 'skLockedOut')}
          </small>
          <code>
            {tx('skDuration', {
              frames: hold.frames,
              secs: seconds(hold.frames),
            })}
          </code>
        </div>
      )}
      <div className="cs-take-slider">
        <span>{tx('skStrength')}</span>
        <Slider
          min={0}
          max={150}
          step={1}
          value={[knobs.strength]}
          onValueChange={([strength]) => change({ strength })}
          aria-label={tx('skStrength')}
        />
        <code>{knobs.strength}%</code>
      </div>
      <div className="sk-pair">
        <Button
          size="sm"
          aria-pressed={knobs.reverse}
          variant={knobs.reverse ? 'secondary' : 'outline'}
          onClick={() => change({ reverse: !knobs.reverse })}
        >
          <StepBack />
          {tx('skReverse')}
        </Button>
        <Button
          size="sm"
          aria-pressed={knobs.mirror}
          variant={knobs.mirror ? 'secondary' : 'outline'}
          onClick={() => change({ mirror: !knobs.mirror })}
        >
          <FlipHorizontal2 />
          {tx('skMirror')}
        </Button>
      </div>
      {!plan.error && <HandOff keys={plan.keys} crop={knobs.crop} />}
    </>
  )
}

function InputField({
  recipe,
  knobs,
  plan,
  change,
}: {
  recipe: SkillRecipe
  knobs: Knobs
  plan: Plan
  change: (p: Partial<Knobs>) => void
}) {
  const tx = useText()
  const id = useId()
  const title = recipe.tool === 'title/1',
    choreo = recipe.tool === 'choreo/1'
  if (recipe.tool === 'camera/1')
    return (
      <AdjustMove recipe={recipe} knobs={knobs} change={change} plan={plan} />
    )
  const label = tx(title ? 'skTitleValue' : choreo ? 'skDesign' : 'skBrief')
  return (
    <>
      {'guide' in recipe && !!recipe.guide && (
        <div className="sk-brief">
          <strong>{tx('skFixed')}</strong>
          <p>{recipe.guide}</p>
        </div>
      )}
      <div className="sk-field">
        <Label htmlFor={id}>{label}</Label>
        <Textarea
          id={id}
          value={knobs.value}
          rows={title ? 2 : 4}
          maxLength={title ? 280 : 1200}
          placeholder={
            title ? label : tx(choreo ? 'skDesignHint' : 'skBriefHint')
          }
          onChange={(e) => change({ value: e.target.value })}
        />
      </div>
      {title && (
        <div className="sk-variants">
          {plan.titles.map((value, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={knobs.variant === i}
              aria-label={tx('skVariant', { letter: letter(i) })}
              onClick={() => change({ variant: i })}
            >
              <code>{letter(i)}</code>
              <span>{value}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
function Details({ entry }: { entry: Entry }) {
  const tx = useText()
  const {
    evidence,
    package: { recipe },
  } = entry
  const reach: Key =
    recipe.tool === 'camera/1'
      ? 'skOneClip'
      : recipe.tool === 'title/1'
        ? 'skOneLayer'
        : recipe.tool === 'animate/1'
          ? 'skAnimation'
          : recipe.tool === 'look/1'
            ? 'skNotApplied'
            : 'skNoPicture'
  return (
    <details className="sk-info">
      <summary>
        <ChevronRight />
        {tx('skTech')} <code>{recipe.tool}</code>
      </summary>
      <dl>
        <dt>{tx('skInput')}</dt>
        <dd>{tx(disclosure(recipe))}</dd>
        <dt>{tx('skOutcome')}</dt>
        <dd>{tx(outputLabel(recipe))}</dd>
        <dt>{tx('skReach')}</dt>
        <dd>{tx(reach)}</dd>
      </dl>
      <p>
        {evidence
          ? tx('skUsage', {
              runs: evidence.completed,
              projects: evidence.projects,
            })
          : tx('skNoRuns')}
      </p>
      {evidence && (
        <small>{tx('skLatest', { date: dateTime(evidence.last) })}</small>
      )}
    </details>
  )
}
export function Controls({
  capture,
  tools,
  returnToPreview,
  entry,
  plan,
  knobs,
  change,
  models,
  model,
  actions,
  active,
  writes,
  edit,
  history,
  run,
  items,
  jump,
}: {
  capture?: ReactNode
  tools?: ReactNode
  returnToPreview?: boolean
  entry: Entry
  plan: Plan
  knobs: Knobs
  change: (p: Partial<Knobs>) => void
  models: ShootModel[]
  model?: ShootModel
  actions: ShootActions
  active: boolean
  writes: Writes
  edit: (edit: EditSkill) => void
  history: (card: SkillCard) => void
  run: () => void
  items: Subject[]
  jump: (source: Subject) => void
}) {
  const tx = useText(),
    draft = useTake()
  const { card, package: seed, needsBinding } = entry
  const { recipe, title } = seed
  const own = card?.mine,
    retired = card?.visibility === 'retired'
  const paid = 'guide' in recipe
  const [confirm, ask] = useState(false)
  const options = supporting(models, recipe)
  const busy = actions.busy || writes.isPending
  const remedy = needsBinding || (!model && paid && card)
  const target =
    !plan.fits && items.find((s) => !s.locked && compatible(recipe, s))
  const issue =
    plan.error && plan.error !== 'skill_value' ? plan.error : undefined
  const altered =
    recipe.tool === 'camera/1' &&
    plan.keys.length >= 2 &&
    (knobs.strength !== 100 || knobs.reverse || knobs.mirror)
  const begin = (copy = false) => {
    const from = {
      ...seed,
      recipe: altered
        ? {
            ...recordMove(plan.keys),
            ...(recipe.hold ? { hold: holdEdge(recipe, knobs.reverse) } : {}),
          }
        : recipe,
    }
    edit(
      makeEdition(
        from,
        copy ? undefined : card,
        needsBinding ? null : (model?.id ?? null),
      ),
    )
  }
  const verb = retired
    ? 'skRestore'
    : remedy
      ? own
        ? 'skRebind'
        : 'skCreatePersonal'
      : paid
        ? 'skReview'
        : 'skTry'
  const invalid =
    retired || remedy ? false : !!plan.error || (paid && !model) || active
  return (
    <>
      <header className="sk-panel-head">
        <div>
          <small>
            {tx(toolLabels[recipe.tool])} ·{' '}
            {tx(
              !card
                ? 'skBuiltin'
                : retired
                  ? 'skRetired'
                  : card.visibility === 'team'
                    ? 'skTeam'
                    : 'skOnlyMe',
            )}
            {card && ' · ' + tx('lookRevShort', { n: card.number })}
          </small>
          <h2>{title}</h2>
        </div>
        {!returnToPreview && (
          <div className="cs-row">
            {own && (
              <Tool
                label={tx('skHistory')}
                disabled={busy}
                onClick={() => history(card)}
              >
                <History />
              </Tool>
            )}
            <Tool
              label={tx('skExport')}
              onClick={() =>
                downloadJson(
                  seed,
                  'cairvo-skill-v' + (card?.number ?? 1) + '.json',
                )
              }
            >
              <Download />
            </Tool>
          </div>
        )}
      </header>
      <div className="sk-fields">
        {tools}
        {!returnToPreview && (
          <>
            {capture}
            {retired && <p className="sk-alert">{tx('skArchived')}</p>}
            {plan.fits && (
              <InputField
                recipe={recipe}
                knobs={knobs}
                change={change}
                plan={plan}
              />
            )}
            {issue && <output className="sk-alert">{tx(issue)}</output>}
            {target && (
              <Button size="sm" variant="outline" onClick={() => jump(target)}>
                <Telescope />
                {tx('skPickTarget', { name: target.name })}
              </Button>
            )}
            {paid && (
              <div className="sk-field">
                {card ? (
                  remedy ? (
                    <p className="sk-alert">
                      {tx(own ? 'skill_rebind' : 'skLockedEdit')}
                    </p>
                  ) : (
                    model && (
                      <span className="cs-take-model">
                        <ProviderLogo provider={model.provider} size="xs" />
                        <span>{model.name}</span>
                        <small>{model.instance}</small>
                      </span>
                    )
                  )
                ) : (
                  <SkillModel
                    models={options}
                    value={model?.id}
                    pick={(model) => change({ model })}
                  />
                )}
                <small>
                  {tx(disclosure(recipe))} · {tx('skCalls')}
                </small>
                {model && !remedy && !retired && (
                  <SkillEstimate recipe={recipe} model={model} />
                )}
              </div>
            )}
            <Details entry={entry} />
            <div className="sk-options">
              {!retired && own && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => begin()}
                >
                  <PencilLine />
                  {tx('skEdit')}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => begin(true)}
              >
                <CopyPlus />
                {tx(
                  altered
                    ? 'skUseInputs'
                    : card && !own
                      ? 'skDuplicate'
                      : 'skSaveAs',
                )}
              </Button>
              {own && !retired && (
                <Tool
                  label={tx('skRetire')}
                  disabled={busy}
                  onClick={() => ask(true)}
                >
                  <Archive />
                </Tool>
              )}
            </div>
          </>
        )}
        <Problem reason={writes.error} dismiss={writes.reset} />
        <Problem reason={actions.error} dismiss={actions.close} />
      </div>
      <footer className="sk-footer">
        {active && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => draft.setState({ history: true, playing: false })}
          >
            <LoaderCircle className="animate-spin" />
            {tx('takeFollow')}
          </Button>
        )}
        <Button
          size="sm"
          loading={busy}
          disabled={busy || invalid}
          onClick={() => (retired || remedy ? begin() : run())}
        >
          {tx(returnToPreview ? 'xpReturn' : verb)}
          <ArrowRight />
        </Button>
        <small>
          {tx(
            retired
              ? 'skRestoreHelp'
              : remedy
                ? 'skCheckBinding'
                : paid
                  ? 'skPriceLater'
                  : 'skNoCharge',
          )}
        </small>
      </footer>
      {own && (
        <ConfirmDialog
          open={confirm}
          onOpenChange={ask}
          title={tx('skRetireTitle', { name: title })}
          description={tx('skRetireHelp')}
          variant="destructive"
          confirmLabel={tx('skRetire')}
          cancelLabel={tx('cancel')}
          onConfirm={() => writes.retire(card)}
        />
      )}
    </>
  )
}
