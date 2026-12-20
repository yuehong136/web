import { useId } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  ArrowRight,
  CopyPlus,
  LoaderCircle,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react'
import type { ShootModel, Direction } from '@/api/creative-shoots'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { getCurrentLanguage } from '@/locales/i18n'
import { Problem, Tool, useText } from './common'
import {
  activeRegion,
  chosen,
  forAction,
  issue,
  letter,
  selectRoute,
  submission,
} from './direction'
import { useSession } from './session'
import { useSetup, useTake } from './shoot-store'
import { CaptionSource, MotionSources, References } from './take-sources'
import { CameraFields } from './take-camera'
import { InkFields } from './take-ink'
import type { ShootActions } from './use-shoots'

function ModelChoice({
  models,
  action,
}: {
  models: ShootModel[]
  action: 'motion' | 'edit' | 'ideas'
}) {
  const tx = useText(),
    draft = useTake()
  const supported = forAction(action, models)
  const model = useSetup((s) => chosen(s, action, models))
  if (!supported.length) return null
  return (
    <Select
      value={model?.id ?? ''}
      onValueChange={(id) => {
        const item = supported.find((m) => m.id === id)
        if (!item) return
        const state = draft.getState()
        draft.setState(
          action === 'ideas'
            ? { modelIds: { ...state.modelIds, ideas: id } }
            : selectRoute(item, state, action),
        )
      }}
    >
      <SelectTrigger
        aria-label={tx(action === 'ideas' ? 'takeIdeas' : 'takeChooseModel')}
      >
        <SelectValue placeholder={tx('takeChooseModel')} />
      </SelectTrigger>
      <SelectContent>
        {supported.map((m) => (
          <SelectItem value={m.id} key={m.id}>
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

function Samples() {
  const tx = useText(),
    draft = useTake()
  const samples = useSetup((s) => s.samples)
  const sample = useSetup((s) => s.sample)
  return (
    <div className="cs-line cs-sample-line">
      <strong>{tx('takeSamples')}</strong>
      <div className="cs-row">
        {samples.map((_, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={sample === i}
            aria-label={tx('takeSample', { letter: letter(i) })}
            onClick={() => draft.setState({ sample: i })}
          >
            {letter(i)}
          </button>
        ))}
        <Tool
          label={tx('cloneSample')}
          disabled={samples.length >= 4}
          onClick={() =>
            draft.setState({
              samples: [...samples, { ...samples[sample] }],
              sample: samples.length,
            })
          }
        >
          <CopyPlus />
        </Tool>
        {samples.length > 1 && (
          <Tool
            label={tx('dropSample')}
            onClick={() =>
              draft.setState({
                samples: samples.filter((_, i) => i !== sample),
                sample: Math.max(0, sample - 1),
              })
            }
          >
            <X />
          </Tool>
        )}
      </div>
    </div>
  )
}
function Prompt({
  models,
  ideasDisabled,
  ask,
}: {
  models: ShootModel[]
  ideasDisabled: boolean
  ask: () => void
}) {
  const tx = useText(),
    draft = useTake()
  const { prompt } = useSetup((s) => s.samples[s.sample])
  const motion = useSetup((s) => s.operation === 'motion')
  const count = useSetup((s) => s.samples.length)
  const agent = forAction('ideas', models)
  // Any later edit replaces the array. Never undo through the author's edits.
  const undo = useSetup((s) =>
    s.suggestionUndo?.applied === s.samples ? s.suggestionUndo : undefined,
  )
  return (
    <>
      <div className="cs-take-prompt">
        <Textarea
          variant="chat"
          maxLength={1800}
          rows={4}
          aria-label={tx('takePrompt')}
          placeholder={tx(motion ? 'takeMotionBrief' : 'takeBrief')}
          value={prompt}
          onChange={(e) =>
            draft.getState().samplePatch({ prompt: e.target.value })
          }
        />
        <div className="cs-line">
          {!!agent.length && (
            <Button
              variant="ghost"
              size="sm"
              disabled={ideasDisabled || !prompt.trim()}
              onClick={ask}
              title={tx(prompt.trim() ? 'takeAskCost' : 'takeAIHint')}
            >
              <Sparkles />
              {tx('takeAI')}
            </Button>
          )}
          {undo ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                draft.setState({
                  samples: undo.prior,
                  sample: undo.index,
                  suggestionUndo: undefined,
                })
              }
            >
              <Undo2 />
              {tx('takeUndoIdeas')}
            </Button>
          ) : (
            <small>{prompt.length} / 1800</small>
          )}
        </div>
      </div>
      {agent.length > 1 && <ModelChoice action="ideas" models={models} />}
      {!motion && count > 1 && (
        <p className="cs-muted">{tx('takeBriefNote')}</p>
      )}
    </>
  )
}

function Options({ model }: { model: ShootModel }) {
  const uid = useId()
  const tx = useText(),
    draft = useTake()
  const motion = useSetup((s) => s.operation === 'motion')
  const region = useSetup(activeRegion)
  const { source, editMode, maskMotion } = useSetup(
    useShallow((s) => ({
      source: s.source,
      editMode: s.editMode,
      maskMotion: s.maskMotion,
    })),
  )
  const span = useSetup((s) => s.range.end - s.range.start)
  const modes = (['whole', 'mask', 'markup'] as const).filter((v) =>
    model.routes.includes(v),
  )
  const labels = {
    whole: 'takeWhole',
    mask: 'takeMask',
    markup: 'takeGuide',
  } as const
  return (
    <>
      {motion ? (
        <>
          <MotionSources model={model} />
          <Label htmlFor={uid} className="cs-check">
            <Checkbox
              id={uid}
              checked={maskMotion}
              onCheckedChange={(v) =>
                draft.setState({ maskMotion: v, hidden: false, playing: false })
              }
            />
            {tx('takeMotionMask')}
          </Label>
        </>
      ) : modes.length > 1 ? (
        <SegmentedControl<Direction['mode']>
          value={editMode}
          size="sm"
          aria-label={tx('takeMode')}
          options={modes.map((value) => ({ value, label: tx(labels[value]) }))}
          onValueChange={(mode) =>
            draft.setState({
              editMode: mode,
              hidden: false,
              playing: false,
              tool: mode === 'markup' ? 'pin' : 'box',
            })
          }
        />
      ) : null}
      {region && <InkFields />}
      {region === 'mask' && !motion && <small>{tx('takeTip')}</small>}
      {!motion && source.asset?.kind === 'video' && span > 1 && (
        <p className="cs-muted">
          {tx(region === 'mask' ? 'takePatch' : 'takeHold')}
        </p>
      )}
      {source.layer && <CaptionSource />}
    </>
  )
}

export function TakeComposer({
  models,
  actions,
  busy,
}: {
  models: ShootModel[]
  actions: ShootActions
  busy: boolean
}) {
  const tx = useText(),
    draft = useTake()
  const { data } = useSession()
  const language = getCurrentLanguage().startsWith('zh') ? 'zh' : 'en'
  const { operation, source, model, hasRefs, canAsk, problem, calls } =
    useSetup(
      useShallow((s) => {
        const body = submission(s, s.source, data.revision, models, language)
        return {
          operation: s.operation,
          source: s.source,
          model: chosen(s, s.operation, models),
          hasRefs: s.editRefs.length > 0,
          canAsk: !!chosen(s, 'ideas', models),
          calls: body.variants.length,
          problem: issue(body, s, s.source, models),
        } as const
      }),
    )
  const editing = operation === 'edit' && !!model
  const local = operation === 'camera' || operation === 'layout'
  const submit = (ideas: boolean) => {
    const s = draft.getState()
    const payload = submission(
      s,
      source,
      data.revision,
      models,
      language,
      ideas ? 'ideas' : s.operation,
    )
    if (!busy && !issue(payload, s, source, models)) actions.quote(payload)
  }
  return (
    <>
      <fieldset
        disabled={actions.busy || source.locked}
        className="cs-direct-controls"
        key={operation}
      >
        {!local && <ModelChoice models={models} action={operation} />}
        {(operation === 'layout' || operation === 'edit') && <Samples />}
        {editing && hasRefs && <References />}
        {operation === 'layout' ? (
          <CaptionSource />
        ) : operation === 'camera' ? (
          <CameraFields />
        ) : (
          <>
            <Prompt
              models={models}
              ideasDisabled={busy || !canAsk}
              ask={() => submit(true)}
            />
            {model ? (
              <Options model={model} />
            ) : (
              <p>{tx('route_unavailable')}</p>
            )}
            {editing && !hasRefs && <References />}
          </>
        )}
      </fieldset>
      <footer className="cs-direct-submit">
        {!actions.intent && (
          <Problem reason={actions.error} dismiss={actions.close} />
        )}
        <div className="cs-line">
          <small>
            {busy && !actions.busy && !source.locked
              ? tx('takeDraftPending')
              : problem
                ? tx(problem)
                : local
                  ? tx('takeNoCharge')
                  : tx(calls === 1 ? 'takeOneCall' : 'takeCallCount', {
                      n: calls,
                    })}
          </small>
        </div>
        <Button disabled={busy || !!problem} onClick={() => submit(false)}>
          {actions.busy ? <LoaderCircle className="animate-spin" /> : null}
          {tx(
            actions.busy
              ? 'takeBusy'
              : operation === 'camera'
                ? 'takeBuild'
                : operation === 'layout'
                  ? 'takeProof'
                  : 'takePreflight',
          )}
          {!actions.busy && <ArrowRight />}
        </Button>
      </footer>
    </>
  )
}
