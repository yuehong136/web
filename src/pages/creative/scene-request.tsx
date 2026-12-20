import { useMemo, useState } from 'react'
import { Check, ChevronRight, History, Save } from 'lucide-react'
import type { Field, RunMode, Selection } from '@/api/creative-runs'
import { voiceNames, TARGET_LIMIT } from '@/api/creative-runs'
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
  type Intent,
} from './scene-work'
import { Organize } from './scene-index'
import { SceneTargets } from './scene-targets'
import type { SceneFocus } from './scene-viewer'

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
  const targets = useMemo(() => {
    const manual = picks && new Set(picks)
    if (manual && manual.size > TARGET_LIMIT) return []
    if (!manual && options.length > TARGET_LIMIT) return []
    return options
      .filter((r) => (manual ? manual.has(r.id) : r.block === block))
      .map((r) => r.id)
  }, [options, picks, block])
  const paid = mode !== 'preview'
  const speech = mode === 'voice'
  const ready = targets.length && (!paid || choice) && !busy && !pending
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
            <small>
              <output>{tx('runSelectN', { n: targets.length })}</output>
            </small>
          </div>
          {options.length ? (
            <SceneTargets
              key={mode}
              block={block}
              targets={targets}
              options={options}
              change={pick}
              speech={speech}
            />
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
