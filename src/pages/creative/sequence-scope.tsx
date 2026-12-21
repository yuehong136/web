import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Clapperboard,
  Layers,
  ArrowRight,
  ScanLine,
  Check,
  AudioLines,
  ChevronDown,
} from 'lucide-react'
import { continuity } from '@/api/creative-continuity'
import type { MissionScope } from '@/api/creative-missions'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useText, Problem } from './common'
import { useSession } from './session'
import { ModelPicker, Prompt, Inputs, SkillShelf } from './director-brief'
import { briefProblem, hasFrames, restricted } from './director-model'
import {
  sceneIndex,
  selectedScenes,
  sampleSelection,
  withSamples,
  type Atlas,
  type Pace,
} from './sequence-model'
import type { Director } from './use-director'

export function useAtlas(d: Director) {
  const { owner, pid, data } = useSession()
  const { id, document } = data.revision
  const info = useQuery({
    queryKey: ['creative', owner, 'continuity', pid, id],
    queryFn: ({ signal }) => continuity.index(pid, id, document, signal),
    gcTime: 0,
    retry: false,
    staleTime: 30000,
  })
  const map = useMemo(
    () => (info.data ? sceneIndex(document, info.data, d.rows) : null),
    [info.data, document, d.rows],
  )
  return { info, map }
}

export function SequenceSwitch({ d }: { d: Director }) {
  const tx = useText()
  const { state, scope, patch } = d
  const { data } = useSession()
  function toggle() {
    const { scope, model, goal, focus, back } = state
    const clips = d.rows.filter((row) => !!row.clip)
    const latest = new Map(
      data.revision.document.book?.roles.map((r) => [
        r.id,
        r.versions.at(-1)?.id,
      ]),
    )
    const targets = clips.filter(
      (r) =>
        scope.targets.includes(r.id) &&
        !restricted(r, null) &&
        !r.clip?.script?.pins.some(
          (p) => !p.exception.trim() && latest.get(p.role_id) !== p.version_id,
        ),
    )
    const references = scope.references.filter((id) =>
      clips.some((c) => c.id === id),
    )
    const next: MissionScope = {
      ...scope,
      targets: targets.map((r) => r.id),
      references,
      fields: scope.fields.filter((f) => f !== 'frames'),
      skills: [],
      previous_id: null,
      image_id: null,
      video_id: null,
      arc: { pace: 'rise', samples: [], auto_trial: false },
    }
    d.dismiss()
    const draft =
      state.alternate ??
      (scope.arc
        ? null
        : { model, goal, focus: targets[0]?.id ?? '', scope: next, back: null })
    if (!draft) {
      d.compose()
      return
    }
    patch({
      ...draft,
      alternate: { scope, model, goal, focus, back },
      grid: false,
      large: false,
    })
  }
  return (
    <SegmentedControl<'edit' | 'arc'>
      className="sq-mode"
      value={scope.arc ? 'arc' : 'edit'}
      size="sm"
      aria-label={tx('sqModePick')}
      disabled={d.write.isPending}
      onValueChange={toggle}
      options={[
        { value: 'edit', label: tx('sqSingle'), icon: <Layers /> },
        { value: 'arc', label: tx('sqMode'), icon: <Clapperboard /> },
      ]}
    />
  )
}

export function SequenceBrief({ d, map }: { d: Director; map: Atlas }) {
  const { scope: s, changeScope, model, models, write } = d
  const tx = useText()
  const arc = s.arc!
  const scenes = selectedScenes(s, map).size
  const issue = map.items.find(
    (item) => s.targets.includes(item.clip.id) && item.issue,
  )?.issue
  const problem =
    issue ??
    (scenes > 18 ? 'arc_scene_limit' : briefProblem(d.brief, models, d.rows))
  const canRead = hasFrames(models, model)
  function change(value: string | null) {
    const next = hasFrames(models, value) ? s : withSamples(s, [])
    d.patch({
      model: value,
      scope: { ...next, fields: value ? next.fields : [], previous_id: null },
    })
  }
  return (
    <>
      <div className="da-scroll">
        <fieldset className="da-stack" disabled={write.isPending}>
          {model && <Prompt d={d} blocked={!!problem} />}
          <div className="sq-setting">
            <strong>
              <AudioLines />
              {tx('sqPace')}
            </strong>
            <SegmentedControl<Pace>
              size="sm"
              fullWidth
              aria-label={tx('sqPace')}
              value={arc.pace}
              onValueChange={(pace) => changeScope({ arc: { ...arc, pace } })}
              options={[
                { value: 'rise', label: tx('sqRise') },
                { value: 'steady', label: tx('sqSteady') },
                { value: 'release', label: tx('sqRelease') },
              ]}
            />
          </div>
          <Problem reason={d.catalog.error}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void d.catalog.refetch()}
            >
              {tx('retry')}
            </Button>
          </Problem>
          <ModelPicker
            label={tx('daModel')}
            value={model}
            options={d.planners}
            empty={tx('daLocal')}
            change={change}
          />
          <Label className="sq-auto">
            <Checkbox
              checked={arc.auto_trial}
              onCheckedChange={(v) =>
                changeScope({ arc: { ...arc, auto_trial: v === true } })
              }
            />
            <span>
              <strong>{tx('sqAuto')}</strong>
              <small>{tx('sqAutoHint')}</small>
            </span>
          </Label>
          {model && (
            <>
              <Inputs d={d} />
              {canRead && (
                <div className="da-section">
                  <div className="da-line">
                    <ScanLine />
                    <strong>
                      {tx('sqMidpoints', { n: arc.samples.length })}
                    </strong>
                  </div>
                  <small>{tx('sqReadNote')}</small>
                  <div className="da-buttons">
                    {arc.samples.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => changeScope(withSamples(s, []))}
                      >
                        {tx('sqNoFrames')}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!d.selected.length}
                      onClick={() =>
                        changeScope(withSamples(s, sampleSelection(s, map)))
                      }
                    >
                      {tx('sqSpread')}
                    </Button>
                  </div>
                </div>
              )}
              <details className="sq-extra">
                <summary>
                  <ChevronDown />
                  {tx('daSkills')}
                  {s.skills.length > 0 && <b> · {s.skills.length}</b>}
                </summary>
                <SkillShelf d={d} />
              </details>
            </>
          )}
          <small>{tx('sqMax')}</small>
        </fieldset>
      </div>
      <footer className="da-footer">
        <small aria-live="polite">
          {problem && problem !== 'daNeedGoal'
            ? tx(problem)
            : tx('sqRange', {
                scenes,
                edit: s.targets.length,
                refs: s.references.length,
              })}
        </small>
        <div className="da-buttons">
          {d.state.back && (
            <Button
              variant="outline"
              disabled={write.isPending}
              onClick={() => d.show(d.state.back!.id)}
            >
              {tx('daBack')}
            </Button>
          )}
          <Button
            loading={write.isPending}
            disabled={!!problem || d.catalog.isPending || write.isPending}
            onClick={d.inspect}
          >
            {tx(
              model
                ? 'daInspect'
                : arc.auto_trial
                  ? 'sqAutoAsk'
                  : 'daLocalPick',
            )}
            {model ? <ArrowRight /> : <Check />}
          </Button>
        </div>
      </footer>
    </>
  )
}
