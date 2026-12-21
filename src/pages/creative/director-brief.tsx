import { useRef, type ReactNode } from 'react'
import {
  ArrowRight,
  Blocks,
  Check,
  ChevronDown,
  ChevronRight,
  Film,
  Image,
  ImagePlus,
  Layers,
  Link2,
  MessageSquareText,
  NotebookTabs,
  ScanEye,
  Sparkles,
  Unlink,
  UserRound,
} from 'lucide-react'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label as CheckLabel } from '@/components/ui/label'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  working,
  type DirectorField,
  type DirectorModel,
} from '@/api/creative-missions'
import { type Label, Problem, Tool, useText, dateTime } from './common'
import { allowed, briefProblem, hasFrames, stateLabel } from './director-model'
import type { Director } from './use-director'
import { useSkills } from './use-skills'

type ModelPickerProps = {
  label: Label
  value: string | null
  options: DirectorModel[]
  empty: Label
  change: (value: string | null) => void
}
function ModelPicker({
  label,
  value,
  options,
  empty,
  change,
}: ModelPickerProps) {
  const tx = useText()
  return (
    <div className="da-picker">
      <span>{tx(label)}</span>
      <Select
        value={value ?? 'none'}
        onValueChange={(s) => change(s === 'none' ? null : s)}
      >
        <SelectTrigger aria-label={tx(label)}>
          <SelectValue placeholder={tx(empty)} />
        </SelectTrigger>
        <SelectContent>
          {options.map((m) => (
            <SelectItem value={m.id} key={m.id}>
              <span className="da-model" title={m.name + ' · ' + m.instance}>
                <ProviderLogo provider={m.provider} size="xs" />
                <span>{m.name}</span>
                <small>{m.instance}</small>
              </span>
            </SelectItem>
          ))}
          <SelectItem value="none">{tx(empty)}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}
function SkillShelf({ d }: { d: Director }) {
  const shelf = useSkills()
  const tx = useText()
  const skills = d.scope.skills
  const cards =
    shelf.data?.pages
      .flatMap((p) => p.items)
      .filter(
        (c) =>
          ['camera/1', 'title/1'].includes(c.package.recipe.tool) &&
          c.visibility !== 'retired',
      ) ?? []
  return (
    <div className="da-section">
      <strong>{tx('daSkills')}</strong>
      <small>{tx('daSkillLimit')}</small>
      <Problem reason={shelf.error} />
      {cards.map((c) => (
        <CheckLabel
          key={c.id}
          htmlFor={'da-skill-' + c.id}
          className="da-check"
        >
          <Checkbox
            id={'da-skill-' + c.id}
            checked={skills.includes(c.id)}
            disabled={!skills.includes(c.id) && skills.length >= 6}
            onCheckedChange={(yes) =>
              d.changeScope({
                skills: yes
                  ? [...skills, c.id]
                  : skills.filter((k) => k !== c.id),
              })
            }
          />
          <span>{c.package.title}</span>
          <small>{tx('vLabel', { n: c.number })}</small>
        </CheckLabel>
      ))}
      {shelf.hasNextPage && (
        <Button
          variant="ghost"
          size="sm"
          disabled={shelf.isFetchingNextPage}
          onClick={() => void shelf.fetchNextPage()}
        >
          {tx('daMore')}
        </Button>
      )}
      {skills.length > 0 && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => d.changeScope({ skills: [] })}
        >
          {tx('daNone')}
        </Button>
      )}
    </div>
  )
}
function Options({ d }: { d: Director }) {
  const { models, state, model, scope: s, patch, changeScope } = d
  const tx = useText()
  const image = allowed(models, 'whole')
  const video = allowed(models, 'first')
  const count = s.skills.length + Number(!!s.image_id) + Number(!!s.video_id)
  return (
    <section className="da-options">
      <Button
        size="sm"
        variant="ghost"
        className="da-toggle"
        aria-expanded={state.reveal}
        onClick={() => patch({ reveal: !state.reveal })}
      >
        <Blocks />
        {tx('daOptions')}
        {count > 0 && <span className="da-count">{count}</span>}
        {state.reveal ? <ChevronDown /> : <ChevronRight />}
      </Button>
      {state.reveal && (
        <div className="da-stack">
          <small>{tx('daDefaults')}</small>
          {model && (image.length > 0 || video.length > 0) && (
            <div className="da-section">
              <strong>{tx('daGeneration')}</strong>
              {image.length > 0 && (
                <ModelPicker
                  label="daImage"
                  value={s.image_id}
                  options={image}
                  empty="daOff"
                  change={(image_id) => changeScope({ image_id })}
                />
              )}
              {video.length > 0 && (
                <ModelPicker
                  label="daVideo"
                  value={s.video_id}
                  options={video}
                  empty="daOff"
                  change={(video_id) => changeScope({ video_id })}
                />
              )}
              <small>{tx('daGenerationInfo')}</small>
            </div>
          )}
          <SkillShelf d={d} />
        </div>
      )}
    </section>
  )
}
function Inputs({ d }: { d: Director }) {
  const { scope: s, models, model, changeScope } = d
  const tx = useText()
  const frames = d.selected.filter((r) => r.clip).length
  const vision = hasFrames(models, model)
  const choices: Array<[DirectorField, Label, ReactNode, boolean]> = [
    ['notes', 'daNotes', <NotebookTabs />, !!frames],
    [
      'lines',
      'daLines',
      <MessageSquareText />,
      d.selected.some((row) => row.clip?.script?.lines.length),
    ],
    [
      'looks',
      'daLooks',
      <UserRound />,
      d.selected.some((row) => row.clip?.script?.pins.length),
    ],
    ['frames', 'daFrames', <ScanEye />, vision && frames > 0 && frames <= 8],
  ]
  return (
    <fieldset className="da-reads">
      <legend>{tx('daReads')}</legend>
      <p>{tx('daNames')}</p>
      <div>
        {choices.map(([field, label, icon, available]) => {
          const included = s.fields.includes(field)
          return (
            <Button
              key={field}
              size="sm"
              className="justify-start aria-pressed:border-accent-line aria-pressed:bg-accent-soft aria-pressed:text-accent-fg"
              variant={included ? 'secondary' : 'outline'}
              aria-pressed={included}
              disabled={!available && !included}
              title={
                field === 'frames'
                  ? tx(vision ? 'daFramesInfo' : 'mission_vision')
                  : tx(label)
              }
              onClick={() =>
                changeScope({
                  fields: included
                    ? s.fields.filter((k) => k !== field)
                    : [...s.fields, field],
                })
              }
            >
              {icon}
              {tx(label)}
              {included && <Check className="ms-auto" />}
            </Button>
          )
        })}
      </div>
      {s.fields.includes('frames') && <small>{tx('daFramesInfo')}</small>}
    </fieldset>
  )
}

const prompts = [
  ['daPrompt1', 'daExample1'],
  ['daPrompt2', 'daExample2'],
  ['daPrompt3', 'daExample3'],
] as const
function Prompt({ d }: { d: Director }) {
  const { state, patch, scope, write } = d
  const ref = useRef<HTMLTextAreaElement>(null)
  const tx = useText()
  const input = scope.previous_id ? 'daFollow' : 'daAsk'
  return (
    <section className="da-composer">
      <h2>{tx(input)}</h2>
      {scope.previous_id && (
        <div className="da-prior">
          <div>
            <Link2 />
            <b>{tx('daPrior')}</b>
            <Tool
              label={tx('daUnlink')}
              onClick={() => d.changeScope({ previous_id: null })}
            >
              <Unlink />
            </Tool>
          </div>
          <small>{tx('daPriorHint')}</small>
        </div>
      )}
      <div className="da-prompt">
        <Textarea
          variant="chat"
          ref={ref}
          rows={4}
          value={state.goal}
          maxLength={1200}
          aria-label={tx(input)}
          placeholder={tx('daInput')}
          onChange={(e) => patch({ goal: e.target.value })}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              (e.metaKey || e.ctrlKey) &&
              !e.nativeEvent.isComposing &&
              !write.isPending &&
              !briefProblem(d.brief, d.models, d.rows)
            ) {
              e.preventDefault()
              d.inspect()
            }
          }}
        />
        <div className="da-suggestions">
          {state.goal.trim() ? (
            <small>{state.goal.length} / 1200</small>
          ) : (
            prompts.map(([label, example]) => (
              <button
                key={label}
                type="button"
                onClick={() => {
                  patch({ goal: tx(example) })
                  ref.current?.focus()
                }}
              >
                {tx(label)}
              </button>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
export function DirectorBrief({
  d,
  arrange,
  leave,
}: {
  d: Director
  arrange?: () => void
  leave: () => void
}) {
  const tx = useText()
  const { model, scope: s, latest, state, models, patch, write } = d
  const problem = briefProblem(d.brief, models, d.rows)
  const hasAnswer = latest && !state.back
  return (
    <>
      <div className="da-scroll">
        <div className="da-stack">
          {hasAnswer && (
            <button
              type="button"
              className="da-recent"
              onClick={() => d.show(latest.id)}
            >
              {latest.kind === 'plan' ? <Sparkles /> : <Film />}
              <span>
                <small>
                  {tx(
                    working(latest) || latest.state === 'paused'
                      ? stateLabel(latest.state)
                      : 'daRecent',
                  )}{' '}
                  · {dateTime(latest.created_at)}
                </small>
                <strong>
                  {latest.title || latest.model?.name || tx('daTreatment')}
                </strong>
              </span>
              <ChevronRight />
            </button>
          )}
          {d.rows.length === 0 ? (
            <section className="da-first">
              <ImagePlus />
              <h2>{tx('daEmpty')}</h2>
              <p>{tx('daEmptyDetail')}</p>
              <Button onClick={leave}>
                <Image />
                {tx('daEmptyAction')}
              </Button>
              {arrange && (
                <Button variant="outline" onClick={arrange}>
                  {tx('daFirstPlan')}
                </Button>
              )}
            </section>
          ) : (
            <fieldset className="da-stack" disabled={write.isPending}>
              {!!model && <Prompt d={d} />}
              {d.catalog.isPending ? (
                <output>{tx('loading')}</output>
              ) : (
                <>
                  <Problem reason={d.catalog.error}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void d.catalog.refetch()}
                    >
                      {tx('retry')}
                    </Button>
                  </Problem>
                  <ModelPicker
                    label="daModel"
                    value={model}
                    options={d.planners}
                    empty="daLocal"
                    change={(value) => {
                      const frames = hasFrames(models, value)
                      patch({
                        model: value,
                        scope: {
                          ...s,
                          fields: value
                            ? s.fields.filter((f) => f !== 'frames' || frames)
                            : [],
                          previous_id: null,
                          image_id: value ? s.image_id : null,
                          video_id: value ? s.video_id : null,
                        },
                      })
                    }}
                  />
                  {model ? (
                    <Inputs d={d} />
                  ) : (
                    <div className="da-info">
                      <Layers />
                      <p>{tx('daLocalDetail')}</p>
                    </div>
                  )}
                  <Options d={d} />
                  {arrange && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="da-first-cut"
                      onClick={arrange}
                    >
                      <Film />
                      {tx('daFirstPlan')}
                      <ChevronRight />
                    </Button>
                  )}
                </>
              )}
            </fieldset>
          )}
        </div>
      </div>
      {!!d.rows.length && (
        <footer className="da-footer">
          <small>
            {problem && problem !== 'daNeedGoal' ? (
              tx(problem)
            ) : (
              <>
                {tx('daScope', {
                  nEdit: s.targets.length,
                  nRef: s.references.length,
                })}
                {problem && <> · {tx(problem)}</>}
              </>
            )}
          </small>
          <div className="da-buttons">
            {state.back && (
              <Button
                variant="outline"
                disabled={write.isPending}
                onClick={() => d.show(state.back!.id)}
              >
                {tx('daBack')}
              </Button>
            )}
            <Button
              loading={write.isPending}
              disabled={!!problem || d.catalog.isPending || write.isPending}
              onClick={d.inspect}
            >
              {tx(model ? 'daInspect' : 'daLocalPick')}
              <ArrowRight />
            </Button>
          </div>
        </footer>
      )}
    </>
  )
}
