import { useMemo, useState } from 'react'
import { Check, ChevronRight, History, Mic2, Save } from 'lucide-react'
import type { Field, RunMode, Selection } from '@/api/creative-runs'
import { voiceNames } from '@/api/creative-runs'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { getCurrentLanguage } from '@/locales/i18n'
import { useDesk, useSession } from './session'
import { isDirty } from './desk'
import { useRunModels } from './use-scene-runs'
import { Problem, useText } from './common'
import {
  descriptions,
  modes,
  shared,
  targetList,
  titleOf,
  type Intent,
  type Target,
} from './scene-work'
import { Organize, ordinal, ScenePoster } from './scene-index'
import { secs } from './cue-strip'
import { TICK } from './dialogue-clock'
import type { SceneFocus } from './scene-viewer'

function PickTarget({
  row,
  checked,
  disabled,
  set,
}: {
  row: Target
  checked: boolean
  disabled: boolean
  set: (on: boolean) => void
}) {
  const tx = useText(),
    { block, shot, cue, id } = row
  const span = cue ? cue.end - cue.start : (block.end - block.start) * TICK
  const name = titleOf(row)
  const title = [
    block.episode?.title,
    cue
      ? tx('lineThis', { n: ordinal(shot.index) })
      : tx('unitShots', { n: block.items.length }),
    cue?.speaker,
    tx('lineDuration', { n: secs(span) }),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Label
      className="cs-run-pick"
      data-picked={checked}
      htmlFor={'target-' + id}
    >
      <Checkbox
        id={'target-' + id}
        aria-label={
          cue
            ? tx('runTargetCue', { n: shot.index + 1, text: name })
            : tx('runTargetScene', { name })
        }
        checked={checked}
        disabled={disabled}
        onCheckedChange={set}
      />
      <ScenePoster item={shot} />
      <span>
        <strong>{name}</strong>
        <small>
          {cue?.voice && <Mic2 />}
          {title}
        </small>
      </span>
    </Label>
  )
}
export function ContextText({
  mode,
  fields,
}: {
  mode: RunMode
  fields: Field[]
}) {
  const tx = useText()
  if (mode === 'preview') return <p>{tx('runQuoteLocal')}</p>
  return (
    <>
      <p>{tx(mode === 'script' ? 'runBasic' : 'runBasicVoice')}</p>
      {fields.length > 0 && (
        <p>
          {tx('runFields')} · {fields.map((f) => tx(shared[f])).join(' · ')}
        </p>
      )}
    </>
  )
}

type Props = SceneFocus & {
  intent?: Intent | null
  quote: (s: Selection) => void
  pending: boolean
  busy: boolean
  save: () => void
  history: () => void
  hasHistory: boolean
}
export function SceneRequest({
  tree,
  item,
  block,
  intent,
  quote,
  pending,
  busy,
  save,
  history,
  hasHistory,
}: Props) {
  const tx = useText(),
    { store } = useSession(),
    models = useRunModels()
  const base = useDesk((s) => s.base),
    dirty = useDesk(isDirty)
  const [mode, setMode] = useState<RunMode>(intent?.mode ?? 'preview')
  const [model, setModel] = useState('')
  const [voice, chooseVoice] = useState<Selection['voice']>('nova')
  const [fields, include] = useState<Field[]>([])
  const allowed = models.data?.filter((m) => m.modes.includes(mode)) ?? []
  const choice = allowed.find((m) => m.id === model) ?? allowed[0]
  const [picks, pick] = useState<string[] | null>(
    intent?.targets ?? (intent?.target ? [intent.target] : null),
  )
  const options = useMemo(() => targetList(tree, mode), [tree, mode])
  const current = options.filter((t) => t.block === block)
  const manual = new Set(picks ?? current.map((t) => t.id))
  const targets = options
    .filter((r) => manual.has(r.id))
    .map((r) => r.id)
    .slice(0, 32)
  const selected = new Set(targets)
  const paid = mode !== 'preview'
  const speech = mode === 'voice'
  const ready = targets.length && (!paid || choice) && !busy && !pending
  const scope = [
    ['scopeBlock', current],
    [
      'scopeEpisode',
      options.filter(
        (t) => block.episode && t.block.episode?.id === block.episode.id,
      ),
    ],
    ...(speech
      ? [['runFresh', options.filter((t) => !t.cue?.voice)] as const]
      : []),
    ['scopeAll', options],
    ['scopeClear', []],
  ] as const
  function send() {
    if (!ready || dirty) return
    store.setState({ playing: false })
    quote({
      revision_id: base.id,
      mode,
      model_id: paid ? choice!.id : null,
      voice: speech ? voice : null,
      fields: mode === 'script' ? fields : [],
      targets,
      language: getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
    })
  }
  return (
    <>
      <div className="cs-seq-form">
        <section>
          <div className="cs-line">
            <strong>{tx('runMake')}</strong>
            {hasHistory && (
              <Button variant="ghost" size="sm" onClick={history}>
                <History />
                {tx('runHistory')}
              </Button>
            )}
          </div>
          <SegmentedControl
            aria-label={tx('runMode')}
            value={mode}
            fullWidth
            options={(['preview', 'script', 'voice'] as const).map((value) => ({
              value,
              label: tx(modes[value]),
            }))}
            onValueChange={(v) => {
              setMode(v)
              setModel('')
              pick(null)
            }}
          />
          <p>{tx(descriptions[mode])}</p>
          {paid &&
            (models.error ? (
              <Problem reason={models.error}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void models.refetch()}
                >
                  {tx('retry')}
                </Button>
              </Problem>
            ) : choice ? (
              <SelectWithSearch
                ariaLabel={tx('runModel')}
                value={choice.id}
                onChange={setModel}
                options={allowed.map((m) => ({
                  label: m.name,
                  value: m.id,
                  description: m.instance,
                  icon: <ProviderLogo provider={m.provider} size="xs" />,
                }))}
              />
            ) : (
              <p>{tx(models.isPending ? 'busy' : 'runNoModel')}</p>
            ))}
          {speech && (
            <SelectWithSearch
              ariaLabel={tx('runVoicePick')}
              value={voice ?? ''}
              onChange={(id) =>
                chooseVoice(voiceNames.find((v) => v === id) ?? 'nova')
              }
              options={voiceNames.map((value) => ({
                value,
                label: value,
              }))}
            />
          )}
        </section>
        <section>
          <div className="cs-line">
            <strong>{tx('runChoose')}</strong>
            <small>{tx('runSelectN', { n: targets.length })}</small>
          </div>
          {options.length ? (
            <>
              <div className="cs-run-scopes">
                {scope.map(([key, rows]) => (
                  <Button
                    size="sm"
                    variant="ghost"
                    key={key}
                    disabled={!rows.length && key !== 'scopeClear'}
                    onClick={() => pick(rows.slice(0, 32).map((r) => r.id))}
                  >
                    {tx(key)}
                  </Button>
                ))}
              </div>
              {options.length > 32 && <small>{tx('runLimit')}</small>}
              <div className="cs-run-options">
                {options.map((row) => (
                  <PickTarget
                    row={row}
                    checked={selected.has(row.id)}
                    key={row.id}
                    disabled={targets.length === 32 && !selected.has(row.id)}
                    set={(on) =>
                      pick(
                        on
                          ? [...targets, row.id]
                          : targets.filter((id) => id !== row.id),
                      )
                    }
                  />
                ))}
              </div>
            </>
          ) : speech ? (
            <Button
              variant="outline"
              onClick={() => store.setState({ scenePane: 'sceneLines' })}
            >
              {tx('runAddCue')}
              <ChevronRight />
            </Button>
          ) : (
            <>
              <small>{tx('runGroupHint')}</small>
              {!item.clip.locked ? (
                <Organize first />
              ) : (
                <small>{tx('sceneGroupLock')}</small>
              )}
            </>
          )}
          {speech &&
            tree.blocks.some((b) => b.items.some((i) => i.clip.locked)) && (
              <p>{tx('runSkipLocked')}</p>
            )}
        </section>
        {mode === 'script' && (
          <section>
            <strong>{tx('runFields')}</strong>
            {(['notes', 'roles', 'dialogue'] as const).map((f) => (
              <Label htmlFor={'share-' + f} className="cs-run-field" key={f}>
                <Checkbox
                  id={'share-' + f}
                  aria-label={tx(shared[f])}
                  checked={fields.includes(f)}
                  onCheckedChange={(v) =>
                    include(v ? [...fields, f] : fields.filter((k) => k !== f))
                  }
                />
                {tx(shared[f])}
              </Label>
            ))}
            <p>{tx('runScriptAdds')}</p>
          </section>
        )}
      </div>
      <footer className="cs-run-foot">
        <small>
          {tx(
            dirty
              ? 'runRevision'
              : busy
                ? 'runBlocked'
                : paid
                  ? 'runNoCharge'
                  : 'runQuoteLocal',
          )}
        </small>
        {dirty ? (
          <Button size="sm" onClick={save}>
            <Save />
            {tx('save')}
          </Button>
        ) : (
          <Button size="sm" disabled={!ready} onClick={send}>
            {pending ? <Check /> : <ChevronRight />}
            {tx(pending ? 'runQuoting' : 'runQuote')}
          </Button>
        )}
      </footer>
    </>
  )
}
