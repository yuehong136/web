import { lazy, Suspense, useLayoutEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { useQuery } from '@tanstack/react-query'
import { studioSkills } from '@/api/creative-skills'
import { Blocks, RefreshCw, Spline, ArrowUpRight } from 'lucide-react'
import { getCurrentLanguage } from '@/locales/i18n'
import {
  isPortableRecipe,
  type SkillSource,
  type SkillPackage,
  type SkillRequest,
} from '@/api/creative-recipes'
import type { ShootModel } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import { useDesk, useSession } from './session'
import { useTake, useSetup } from './shoot-store'
import { Problem, useText } from './common'
import { type ShootActions } from './use-shoots'
import { type Subject } from './direction'
import { skillKeys, useSkills, useSkillWrites, type Shelf } from './use-skills'
import {
  type Entry,
  type Knobs,
  type EditSkill,
  compatible,
  pack,
  starterLabels,
  initialKnobs,
  makeEdition,
  motionPreview,
  supporting,
  demoRecipe,
} from './skill-model'
import { displayCurve, reframe } from './skill-timing'
import { SkillStage } from './skill-stage'
import { type ShelfGroup, SkillPicker } from './skill-picker'
import { Controls } from './skill-controls'
import { SkillEditor, SkillHistory } from './skill-editor'
import deskStyles from './skill-desk.css?inline'
import controlsStyles from './skill-controls.css?inline'
import experienceStyles from './skill-experience.css?inline'
import { CompareTools, useComparison } from './skill-comparison'
import { GuideButton } from './skill-kit'
import { CaptureDialog } from './skill-capture'
import reviewStyles from './skill-review.css?inline'

const TransferPicker = lazy(() =>
  import('./skill-transfer-picker').then((m) => ({
    default: m.TransferPicker,
  })),
)
const Importer = lazy(() =>
  import('./skill-importer').then((m) => ({ default: m.SkillImporter })),
)
function useEntries(shelf: Shelf, models: ShootModel[], choice?: string) {
  const { t } = useTranslation()
  const { owner, start, data } = useSession()
  const pages = shelf.data?.pages
  const link = start?.transfer
  // A directly opened edition can be older than the first page of *other* skills.
  // Never bring back an old pin when a fetched page already lists its replacement.
  const indirect =
    link &&
    choice === link.edition &&
    data.revision.id === link.base &&
    shelf.hasNextPage &&
    !shelf.error &&
    !pages?.some((page) => page.items.some((c) => c.series_id === link.series))
      ? link
      : undefined
  const exact = useQuery({
    queryKey: [
      ...skillKeys.root(owner),
      'transfer',
      indirect?.series,
      indirect?.edition,
    ],
    queryFn: ({ signal }) =>
      studioSkills.transferable(indirect!.series, indirect!.edition, signal),
    enabled: !!indirect,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: 30000,
  })
  const pinned =
    indirect && !exact.error && exact.isFetchedAfterMount
      ? exact.data
      : undefined
  const entries = useMemo(() => {
    const result = new Map<string, Entry>()
    const head = pages?.[0]
    if (!head) return []
    for (const key of Object.keys(
      starterLabels,
    ) as (keyof typeof starterLabels)[]) {
      const recipe = head.builtins[key]
      if (!recipe || ('guide' in recipe && !supporting(models, recipe).length))
        continue
      result.set(key, {
        id: key,
        package: pack(t('creative.' + starterLabels[key]), recipe),
        evidence: head.evidence[key],
      })
    }
    if (pinned)
      result.set(pinned.id, {
        id: pinned.id,
        card: pinned,
        package: pinned.package,
        needsBinding: false,
      })
    for (const page of pages ?? []) {
      for (const card of page.items) {
        if (result.has(card.id)) continue
        result.set(card.id, {
          id: card.id,
          card,
          package: card.package,
          needsBinding: page.needs_binding.includes(card.id),
          evidence: page.evidence[card.id],
        })
      }
    }
    return Array.from(result.values())
  }, [pages, models, t, pinned])
  return { entries, resolving: !!indirect && exact.isPending }
}
type Props = {
  original: ReturnType<typeof useTake>
  models: ShootModel[]
  actions: ShootActions
  focus: boolean
  active: boolean
  items: Subject[]
  jump: (next: Subject, id: string) => void
}
export function SkillDesk({
  original: draft,
  models,
  actions,
  active,
  focus,
  items,
  jump,
}: Props) {
  const { data, store, sharedBranch } = useSession()
  const tx = useText()
  const target = useStore(draft, (s) => s.source)
  const capturing = useDesk((s) => s.captureFrom === target.id)
  const closeCapture = () => store.setState({ captureFrom: undefined })
  const source = useSetup((s) => s.source)
  const start = useSetup((s) => s.range.start)
  const end = useSetup((s) => s.range.end)
  const choice = useSetup((s) => s.skillChoice)
  const inputs = useSetup((s) => s.skillInputs)
  const editing = useStore(draft, (s) => s.skillEdit)
  const shelf = useSkills()
  const { entries, resolving } = useEntries(shelf, models, choice)
  const [transferring, transfer] = useState<string>()
  const [group, filter] = useState<ShelfGroup>('skCurrent')
  const [importing, toggle] = useState(false)
  const [point, select] = useState(0)
  const [variant, chooseVariant] = useState(0)
  const history = useSetup((s) => s.skillTrace)
  const inspect = (skillTrace?: SkillSource) => draft.setState({ skillTrace })
  const writes = useSkillWrites((card) => {
    draft.setState({
      skillChoice: card.id,
      skillEdit: undefined,
      playing: false,
    })
    filter(card.visibility === 'retired' ? 'skRetired' : 'skMine')
    inspect(undefined)
  })
  const busy = actions.busy || writes.isPending
  const allowed = shelf.data?.pages[0]?.can_share ?? false
  const entry = choice
    ? entries.find((e) => e.id === choice)
    : entries.find(
        (e) =>
          e.card?.visibility !== 'retired' &&
          compatible(e.package.recipe, source),
      )
  const seed = editing?.seed ?? history?.selected.package ?? entry?.package
  const recipe = seed?.recipe
  const base = useMemo(
    () => recipe && initialKnobs(source, recipe),
    [source, recipe],
  )
  const custom = entry && inputs?.[entry.id]
  const knobEdit = !!editing || !!history
  const knobs = useMemo(
    () => base && (knobEdit ? { ...base, variant } : (custom ?? base)),
    [base, custom, knobEdit, variant],
  )
  const plan = useMemo(
    () =>
      recipe && knobs && motionPreview(recipe, knobs, source, { start, end }),
    [recipe, knobs, source, start, end],
  )
  const prior = editing?.base ?? history?.latest
  const proposal = editing?.proposal
  const reference = useMemo(() => {
    const prev = prior?.package.recipe ?? proposal
    if (
      !prev ||
      prev.tool !== recipe?.tool ||
      'guide' in prev ||
      JSON.stringify(prev) === JSON.stringify(recipe)
    )
      return
    const old = motionPreview(
      prev,
      { ...initialKnobs(source, prev), variant },
      source,
      { start, end },
    )
    if (old.error) return
    return { number: prior?.number, plan: old }
  }, [prior, proposal, recipe, source, variant, start, end])
  const options = recipe ? supporting(models, recipe) : []
  const preferred = entry?.card
    ? entry.card.binding?.id
    : (knobs?.model ?? options[0]?.id)
  const model = options.find((m) => m.id === preferred)
  const portable =
    !knobEdit && entry?.card && isPortableRecipe(entry.card) && !sharedBranch
      ? entry.card
      : undefined
  function request(frame: number): SkillRequest | undefined {
    if (!entry || !knobs || editing || history) return
    const { strength, reverse, mirror, value, crop } = knobs
    return {
      revision_id: data.revision.id,
      target_id: source.id,
      model_id: model?.id ?? null,
      language: getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
      start,
      end,
      frame,
      ...(crop !== undefined && crop !== 500 ? { crop } : {}),
      skill: {
        source: entry.id,
        value,
        controls: { strength, reverse, mirror },
      },
    }
  }
  const check = useComparison(
    portable,
    portable ? request(start) : undefined,
    plan,
    knobs?.variant ?? 0,
  )
  const camera = editing && recipe?.tool === 'camera/1' ? recipe : undefined
  const index = camera ? Math.min(point, camera.points.length - 1) : 0
  const rig = useMemo(
    () => camera && displayCurve(camera, { start, end })[index],
    [camera, start, end, index],
  )
  const seek = useSetup((s) => s.seek)
  const studio = useDesk((s) => s.directing)
  useLayoutEffect(() => {
    if (studio && rig)
      seek(start + Math.round((rig.at * (end - start - 1)) / 10000))
  }, [rig, start, end, seek, studio])
  function reset() {
    check.close()
    writes.reset()
    if (actions.error) actions.close()
    inspect(undefined)
    chooseVariant(0)
    select(0)
  }
  function edit(v?: EditSkill) {
    reset()
    closeCapture()
    draft.setState({ skillEdit: v, playing: false })
  }
  function choose(e: Entry) {
    reset()
    draft.setState({ skillChoice: e.id, playing: false })
  }
  function create() {
    const tool = source.clip
      ? 'camera/1'
      : source.layer?.kind === 'text'
        ? 'title/1'
        : 'look/1'
    const fresh = demoRecipe(tool, { tool: 'ideas/1', guide: '' })
    edit(makeEdition(pack('', fresh)))
  }
  function saveKnobs(patch: Partial<Knobs>) {
    if (!entry || !knobs) return
    draft.setState({
      skillInputs: { ...inputs, [entry.id]: { ...knobs, ...patch } },
      playing: false,
    })
  }
  function run() {
    if (
      !entry ||
      !knobs ||
      !recipe ||
      !plan ||
      plan.error ||
      active ||
      busy ||
      editing ||
      history ||
      entry.needsBinding ||
      entry.card?.visibility === 'retired'
    )
      return
    if (check.screen?.readOnly) {
      check.screen.change('preview')
      return
    }
    const input = request(draft.getState().range.frame)
    if (input) actions.skill(input)
  }
  function load(seed: SkillPackage) {
    toggle(false)
    edit(makeEdition(seed))
  }
  const capture = !sharedBranch &&
    target.clip &&
    target.asset?.origin.action === 'camera' &&
    target.asset.origin.kind === 'shoot' &&
    target.asset.origin.raw === false && (
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => {
          draft.setState({ playing: false })
          store.setState({ captureFrom: target.id })
        }}
      >
        <Spline />
        {tx('xpCapture')}
      </Button>
    )
  const failure = (
    <Problem reason={shelf.error}>
      <Button variant="outline" size="sm" onClick={() => void shelf.refetch()}>
        {tx('retry')}
      </Button>
    </Problem>
  )
  if (resolving) return <output className="sk-loading">{tx('loading')}</output>
  if (!shelf.data && !editing)
    return (
      <div className="sk-loading">
        {shelf.isPending ? <output>{tx('loading')}</output> : failure}
      </div>
    )
  return (
    <div
      className="sk-desk"
      data-focus={focus}
      data-mode={editing ? 'edit' : history ? 'history' : 'use'}
    >
      <style>{deskStyles}</style>
      <style>{controlsStyles}</style>
      <style>{experienceStyles}</style>
      {portable && transferring === portable.id && (
        <Suspense fallback={<output>{tx('loading')}</output>}>
          <TransferPicker card={portable} close={() => transfer(undefined)} />
        </Suspense>
      )}
      {capturing && !sharedBranch && studio && (
        <CaptureDialog
          close={closeCapture}
          blocked={!!editing || !!history}
          busy={busy}
          accept={edit}
        />
      )}

      {(editing || history) && <style>{reviewStyles}</style>}
      {!focus && !editing && !history && (
        <SkillPicker
          selected={entry?.id}
          group={group}
          setGroup={filter}
          shelf={shelf}
          entries={entries}
          choose={choose}
          busy={busy}
          create={create}
          importFile={() => toggle(true)}
        />
      )}
      {plan && recipe ? (
        <SkillStage
          key={editing ? 'editing' : 'stage:' + (entry?.id ?? 'default')}
          plan={plan}
          reference={reference}
          proof={check.screen}
          crop={editing?.recovered?.result.plate.crop ?? knobs?.crop}
          recipe={recipe}
          busy={busy}
          focus={focus}
          editing={
            editing && camera && rig
              ? {
                  point: rig,
                  select,
                  onPoint: (p) => {
                    draft.setState({
                      skillEdit: {
                        ...editing,
                        seed: {
                          ...editing.seed,
                          recipe: reframe(camera, index, { x: p.x, y: p.y }),
                        },
                      },
                      playing: false,
                    })
                  },
                }
              : undefined
          }
        />
      ) : (
        <div className="sk-loading">
          <Blocks />
          {tx('skBrowse')}
        </div>
      )}
      {!focus && (
        <aside
          className="sk-panel"
          key={editing ? 'editor' : history ? 'history' : (choice ?? 'default')}
          aria-label={tx('skDesk')}
        >
          {!!shelf.error && failure}
          {editing && plan ? (
            <SkillEditor
              edit={editing}
              change={(skillEdit) =>
                draft.setState({ skillEdit, playing: false })
              }
              models={models}
              plan={plan}
              point={index}
              select={select}
              close={() => edit()}
              writes={writes}
              share={allowed}
              variant={variant}
              choose={chooseVariant}
            />
          ) : history ? (
            <SkillHistory
              {...history}
              point={point}
              select={select}
              variant={variant}
              choose={chooseVariant}
              pick={(selected) => {
                inspect({ ...history, selected })
                select(0)
                chooseVariant(0)
                const s = draft.getState()
                s.seek(s.range.start)
              }}
              close={reset}
              edit={edit}
            />
          ) : entry && knobs && plan ? (
            <Controls
              tools={
                portable && (
                  <CompareTools key={portable.id} check={check} busy={busy}>
                    <GuideButton
                      card={portable}
                      initial={end - start}
                      disabled={busy || !!check.screen?.readOnly}
                    />
                    <Button
                      size="sm"
                      className="xp-transfer"
                      variant="outline"
                      aria-haspopup="dialog"
                      disabled={busy || !!check.screen?.readOnly}
                      onClick={() => {
                        draft.setState({ playing: false })
                        transfer(portable.id)
                      }}
                    >
                      <ArrowUpRight />
                      {tx('xpTransfer')}
                    </Button>
                  </CompareTools>
                )
              }
              returnToPreview={check.screen?.readOnly}
              capture={
                capture && (
                  <div className="xp-proofs">
                    {capture}
                    {recipe?.tool === 'camera/1' && (
                      <small>{tx('xpDouble')}</small>
                    )}
                  </div>
                )
              }
              entry={entry}
              plan={plan}
              knobs={knobs}
              change={saveKnobs}
              models={models}
              model={model}
              actions={actions}
              active={active}
              writes={writes}
              edit={edit}
              history={(card) => {
                reset()
                const s = draft.getState()
                s.seek(s.range.start)
                inspect({ latest: card, selected: card, evidence: {} })
              }}
              run={run}
              items={items}
              jump={(s) => jump(s, entry.id)}
            />
          ) : (
            <div className="sk-missing">
              {capture}
              <p>{tx(choice ? 'skill_changed' : 'skNone')}</p>
              <Button
                variant="outline"
                onClick={() => {
                  draft.setState({ skillChoice: undefined })
                  filter('skCurrent')
                  void shelf.refetch()
                }}
              >
                <RefreshCw />
                {tx('skReload')}
              </Button>
            </div>
          )}
        </aside>
      )}
      {importing && (
        <Suspense fallback={<output>{tx('loading')}</output>}>
          <Importer open={load} close={() => toggle(false)} />
        </Suspense>
      )}
    </div>
  )
}
