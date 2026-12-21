import { useId, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  CopyPlus,
  Plus,
  Users,
  X,
} from 'lucide-react'
import {
  edition,
  type SkillCard,
  type SkillRecipe,
} from '@/api/creative-recipes'
import type { ShootModel } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import { dateTime, Problem, Tool, useText } from './common'
import { letter } from './direction'
import { useDesk } from './session'
import { SkillModel, HandOff } from './skill-controls'
import { SkillEstimate } from './skill-estimate'
import { KeyFrameEditor } from './skill-keyframes'
import { toolIcons } from './skill-picker'
import {
  tools,
  toolLabels,
  supporting,
  demoRecipe,
  disclosure,
  pack,
  makeEdition,
  type EditSkill,
  type motionPreview,
} from './skill-model'
import { useEditions, type Writes } from './use-skills'

type TitleRecipe = Extract<SkillRecipe, { tool: 'title/1' }>
function TitleFields({
  recipe,
  update,
  choose,
  chosen,
}: {
  recipe: TitleRecipe
  update: (r: TitleRecipe) => void
  choose: (n: number) => void
  chosen: number
}) {
  const tx = useText()
  const { patterns } = recipe
  return (
    <>
      <p className="sk-hint">{tx('skPatternHelp')}</p>
      {patterns.map((v, i) => (
        <div className="sk-pattern" data-active={i === chosen} key={i}>
          <code>{letter(i)}</code>
          <Textarea
            rows={1}
            aria-label={tx('skPattern', { letter: letter(i) })}
            maxLength={120}
            value={v}
            onFocus={() => choose(i)}
            onChange={(e) =>
              update({
                ...recipe,
                patterns: patterns.map((p, j) =>
                  j === i ? e.target.value : p,
                ),
              })
            }
          />
          <Tool
            label={tx('remove')}
            disabled={patterns.length < 2}
            onClick={() => {
              update({
                ...recipe,
                patterns: patterns.filter((_, j) => i !== j),
              })
              choose(Math.max(0, i - 1))
            }}
          >
            <X />
          </Tool>
        </div>
      ))}
      {patterns.length < 4 && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const next = [
              '{text}',
              '「{text}」',
              '— {text} —',
              '{text} · 01',
              '《{text}》',
            ].find((s) => !patterns.includes(s))!
            update({ ...recipe, patterns: [...patterns, next] })
            choose(patterns.length)
          }}
        >
          <Plus />
          {tx('skAddStyle')}
        </Button>
      )}
    </>
  )
}
function RecipeDiff({ edit, model }: { edit: EditSkill; model?: ShootModel }) {
  const tx = useText()
  const { base, seed, visibility } = edit
  const describe = (
    recipe: SkillRecipe,
    binding?: Pick<ShootModel, 'id' | 'name' | 'instance'> | null,
  ) => (
    <div>
      <strong>{tx(toolLabels[recipe.tool])}</strong>
      <span>{tx(disclosure(recipe))}</span>
      {'guide' in recipe ? (
        <>
          <small>
            {binding
              ? binding.name + ' · ' + binding.instance
              : tx('skNeedsModel')}
          </small>
          <small>{tx('skOneCharge')}</small>
          {binding && <SkillEstimate recipe={recipe} model={binding} />}
        </>
      ) : (
        <small>
          {recipe.tool === 'camera/1'
            ? tx('skFrames', { amount: recipe.points.length })
            : tx('skApplyInput', { n: recipe.patterns.length })}
        </small>
      )}
    </div>
  )
  const changed =
    base && JSON.stringify(base.package.recipe) !== JSON.stringify(seed.recipe)
  return (
    <div className="sk-diff">
      <strong>{tx('skChanges')}</strong>
      <div>
        {base && (
          <>
            <small>
              {tx('skBase')} · v{base.number}
            </small>
            {describe(base.package.recipe, base.binding)}
            <ArrowRight />
          </>
        )}
        <small>
          {tx(base ? 'skNext' : 'skChooseTool')} · v{(base?.number ?? 0) + 1}
        </small>
        {describe(seed.recipe, model)}
      </div>
      {changed && (
        <small>
          {tx('guide' in seed.recipe ? 'skGuideChanged' : 'skSettingsChanged')}
        </small>
      )}
      <small>
        {tx('skAudience')} · {tx(visibility === 'team' ? 'skTeam' : 'skOnlyMe')}
      </small>
    </div>
  )
}
export function SkillEditor({
  edit,
  change,
  models,
  plan,
  point,
  select,
  close,
  writes,
  share,
  variant,
  choose,
}: {
  edit: EditSkill
  change: (edit: EditSkill) => void
  models: ShootModel[]
  plan: ReturnType<typeof motionPreview>
  point: number
  select: (i: number) => void
  close: () => void
  writes: Writes
  share: boolean
  variant: number
  choose: (n: number) => void
}) {
  const tx = useText()
  const uid = useId(),
    sharing = useId(),
    guide = useId()
  const [discard, ask] = useState(false)
  const [original] = useState(edit)
  const { seed, base } = edit
  const { recipe } = seed
  const rigs = useDesk((s) => s.doc.book?.cameras)
  const options = supporting(models, recipe)
  const model = options.find((m) => m.id === edit.model)
  const checked = edition.safeParse({
    package: seed,
    model_id: model?.id ?? null,
    visibility: edit.visibility,
  })
  const update = (next: SkillRecipe) =>
    change({ ...edit, seed: { ...seed, recipe: next } })
  const dirty = JSON.stringify(original) !== JSON.stringify(edit)
  const blocked =
    !checked.success ||
    writes.isPending ||
    (!share && edit.visibility === 'team')
  const current = recipe.tool
  const save = () => {
    if (!blocked && checked.success) writes.save(checked.data, base)
  }
  return (
    <>
      <header className="sk-panel-head">
        <Tool
          label={tx('skBackShelf')}
          disabled={writes.isPending}
          onClick={() => (dirty ? ask(true) : close())}
        >
          <ChevronLeft />
        </Tool>
        <div>
          <small>{tx(base ? 'skEdit' : 'skNew')}</small>
          <h2>
            {base
              ? tx('skVersionLine', {
                  version: base.number + 1,
                  name: seed.title.trim() || base.package.title,
                })
              : tx('skUnsaved')}
          </h2>
        </div>
        {base && (
          <Tool
            label={tx('skCreatePersonal')}
            onClick={() =>
              change({
                ...makeEdition(seed, undefined, edit.model),
                visibility: 'private',
              })
            }
          >
            <CopyPlus />
          </Tool>
        )}
      </header>
      <div className="sk-fields">
        <div className="sk-field">
          <Label htmlFor={uid}>{tx('skRename')}</Label>
          <Input
            id={uid}
            maxLength={80}
            value={seed.title}
            placeholder={tx('skPlaceholder')}
            onChange={(e) =>
              change({ ...edit, seed: { ...seed, title: e.target.value } })
            }
          />
        </div>
        <div className="sk-field">
          <Label>{tx('skChooseTool')}</Label>
          <Select
            value={current}
            onValueChange={(id) => {
              const tool = tools.find((t) => t === id)
              if (!tool || tool === current) return
              const next = demoRecipe(tool, recipe)
              change({ ...edit, model: null, seed: { ...seed, recipe: next } })
              select(0)
              choose(0)
            }}
          >
            <SelectTrigger aria-label={tx('skSwap')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tools.map((tool) => {
                const Icon = toolIcons[tool]
                const example = demoRecipe(tool, recipe)
                return (
                  <SelectItem
                    value={tool}
                    key={tool}
                    disabled={
                      'guide' in example &&
                      !supporting(models, example).length &&
                      tool !== current
                    }
                  >
                    <span className="cs-row">
                      <Icon />
                      {tx(toolLabels[tool])}
                    </span>
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
        </div>
        {recipe.tool === 'camera/1' ? (
          <>
            {!!rigs?.length && (
              <Select
                value=""
                onValueChange={(id) => {
                  const rig = rigs.find((c) => c.id === id)
                  if (rig) {
                    change({
                      ...edit,
                      seed: pack(rig.title, {
                        tool: 'camera/1',
                        points: rig.keys,
                      }),
                    })
                    select(0)
                  }
                }}
              >
                <SelectTrigger aria-label={tx('skCurrentCamera')}>
                  <SelectValue placeholder={tx('skCurrentCamera')} />
                </SelectTrigger>
                <SelectContent>
                  {rigs.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <KeyFrameEditor
              camera={recipe}
              keys={plan.keys}
              index={point}
              update={update}
              select={select}
            />
            {plan.error ? (
              <p className="sk-alert">{tx(plan.error)}</p>
            ) : (
              <HandOff keys={plan.keys} />
            )}
          </>
        ) : recipe.tool === 'title/1' ? (
          <TitleFields
            recipe={recipe}
            update={update}
            choose={choose}
            chosen={variant}
          />
        ) : (
          <>
            <div className="sk-field">
              <Label htmlFor={guide}>{tx('skFixed')}</Label>
              <Textarea
                id={guide}
                value={recipe.guide}
                onChange={(e) => update({ ...recipe, guide: e.target.value })}
                rows={3}
                placeholder={tx('skPromptHint')}
                maxLength={480}
              />
              <small>{tx('skFixedNote')}</small>
            </div>
            <SkillModel
              models={options}
              value={model?.id}
              pick={(model) => change({ ...edit, model })}
            />
            <small>{tx('skCheckBinding')}</small>
          </>
        )}
        {(share || edit.visibility === 'team') && (
          <div className="sk-share">
            <Label className="cs-check" htmlFor={sharing}>
              <Checkbox
                id={sharing}
                checked={edit.visibility === 'team'}
                onCheckedChange={(checked) =>
                  change({ ...edit, visibility: checked ? 'team' : 'private' })
                }
              />
              <Users />
              {tx('skShare')}
            </Label>
            <small>
              {tx(edit.visibility === 'team' ? 'skShareHelp' : 'skKeepPrivate')}
            </small>
          </div>
        )}
        <RecipeDiff edit={edit} model={model} />
        <Problem reason={writes.error} dismiss={writes.reset} />
      </div>
      <footer className="sk-footer">
        {!checked.success && !!seed.title.trim() && (
          <output className="sk-alert">
            {tx('guide' in recipe && !model ? 'skill_binding' : 'skInvalid')}
          </output>
        )}
        <Button
          size="sm"
          disabled={blocked}
          loading={writes.isPending}
          onClick={save}
        >
          <Check />
          {tx(base ? 'skSaveNew' : 'skKeep')}
        </Button>
        <small>{tx('skPersonalOnly')}</small>
      </footer>
      <ConfirmDialog
        open={discard}
        onOpenChange={ask}
        title={tx('skDismissTitle')}
        description={tx('skDismissHint')}
        confirmLabel={tx('skDiscard')}
        cancelLabel={tx('skContinue')}
        variant="destructive"
        onConfirm={close}
      />
    </>
  )
}

export function SkillHistory({
  latest,
  selected,
  pick,
  close,
  edit,
}: {
  latest: SkillCard
  selected: SkillCard
  pick: (row: SkillCard) => void
  close: () => void
  edit: (draft: EditSkill) => void
}) {
  const tx = useText()
  const history = useEditions(latest.series_id)
  const rows = history.data?.pages.flatMap((page) => page.items) ?? []
  const head = rows[0] ?? latest
  const prior = selected.id !== head.id
  return (
    <>
      <header className="sk-panel-head">
        <Tool label={tx('skBackShelf')} onClick={close}>
          <ChevronLeft />
        </Tool>
        <div>
          <small>{tx('skHistory')}</small>
          <h2>{head.package.title}</h2>
        </div>
      </header>
      <div className="sk-fields">
        <p className="sk-hint">{tx('skRestoreHelp')}</p>
        <div className="sk-versions">
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              aria-pressed={row.id === selected.id}
              onClick={() => pick(row)}
            >
              <code>v{row.number}</code>
              <span>
                <strong>{row.package.title}</strong>
                <small>
                  {tx(toolLabels[row.package.recipe.tool])} ·{' '}
                  {tx(
                    row.visibility === 'team'
                      ? 'skTeam'
                      : row.visibility === 'private'
                        ? 'skOnlyMe'
                        : 'skRetired',
                  )}
                </small>
                <small>{dateTime(row.created_at)}</small>
              </span>
              {row.id === head.id && <small>{tx('skNow')}</small>}
            </button>
          ))}
        </div>
        {history.isPending && <output>{tx('loading')}</output>}
        <Problem reason={history.error}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void history.refetch()}
          >
            {tx('retry')}
          </Button>
        </Problem>
        {history.hasNextPage && (
          <Button
            variant="ghost"
            size="sm"
            loading={history.isFetchingNextPage}
            onClick={() => void history.fetchNextPage()}
          >
            {tx('skLoadOlder')}
          </Button>
        )}
        {'guide' in selected.package.recipe && (
          <div className="sk-brief">
            <strong>{tx('skFixed')}</strong>
            <p>{selected.package.recipe.guide || tx('skFixedEmpty')}</p>
          </div>
        )}
      </div>
      <footer className="sk-footer">
        <Button
          size="sm"
          disabled={!rows.length}
          onClick={() => {
            const candidate = makeEdition(selected.package, head)
            edit({
              ...candidate,
              visibility: prior ? 'private' : candidate.visibility,
            })
          }}
        >
          {prior
            ? tx('skFromHistory', { version: selected.number })
            : tx('skRevise')}
          <ArrowRight />
        </Button>
        <small>{tx(prior ? 'skOldVersion' : 'skNow')}</small>
      </footer>
    </>
  )
}
