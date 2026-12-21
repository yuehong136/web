import { useMemo, useRef, useState } from 'react'
import { ChevronRight, Clapperboard, LockKeyhole } from 'lucide-react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { APIError } from '@/api/client'
import { creative, newId } from '@/api/creative'
import type { Snapshot, StudioCapabilities } from '@/api/creative-document'
import { director } from '@/api/creative-director'
import { continuity, type ContinuityIndex } from '@/api/creative-continuity'
import type { Permission, ProjectBrief } from '@/api/creative-missions'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { ChoiceRow } from '@/components/skill-use/choice-row'
import { useSkillText, type Choice } from '@/components/skill-use/model'
import { getCurrentLanguage } from '@/locales/i18n'
import { keyOf, Problem, useText } from './common'
import { Poster, type Space } from './media'
import { briefProblem, allowed, roleOf, type Role } from './director-model'
import { ModelPicker } from './director-brief'
import { trialScope, type Origin } from './trial-model'
import { TrialReview, type Offer } from './trial-review'

type Props = {
  space: Space
  bid: string
  choices: Choice[]
  goal: string
  caps: StudioCapabilities
  remember?: (origin: Origin) => () => void
  complete: (origin: Origin) => void
  back: () => void
  lock: (busy: boolean) => void
}
function Draft({
  space,
  choices,
  goal,
  back,
  bid,
  caps,
  index,
  data,
  complete,
  remember,
  lock,
}: Props & { data: Snapshot; index?: ContinuityIndex }) {
  const tx = useSkillText(),
    text = useText()
  const { owner, pid } = space
  const language = getCurrentLanguage().startsWith('zh') ? 'zh' : 'en'
  const trial = useMemo(
    () => trialScope({ choices, data, caps, index, language, host: 'agent' }),
    [choices, data, caps, index, language],
  )
  const [scope, set] = useState(trial.scope)
  const [model, plan] = useState<string | null>(null)
  const [prompt, edit] = useState(goal)
  const [review, check] = useState<Offer | null>(null)
  const latch = useRef(false)
  const catalog = useQuery({
    queryKey: ['creative', owner, 'director-models'],
    queryFn: ({ signal }) => director.models(signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const models = catalog.data ?? []
  const brief: ProjectBrief = {
    scope,
    model_id: model,
    goal: model ? prompt.trim() : '',
  }
  const problem = briefProblem(
    brief,
    models,
    trial.items.map((i) => i.row),
  )
  const send = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    retry: false,
    gcTime: 0,
    mutationFn: async (auth?: Permission) => {
      if (!review) {
        const offer = await director.quote(pid, brief, data.revision.document)
        check({ offer, key: newId(), brief })
        return
      }
      if (!auth) throw new Error('confirmation_required')
      const origin = { pid, bid, request: review.key }
      const rollback = remember?.(origin)
      try {
        await director.plan(
          pid,
          review.brief,
          review.offer.expires,
          auth,
          review.key,
        )
      } catch (e) {
        // A lost response is not a failed purchase. Reconcile by the original key, never by POSTing again.
        if (
          e instanceof APIError &&
          e.status >= 400 &&
          e.status < 500 &&
          e.status !== 408
        ) {
          rollback?.()
          throw e
        }
      }
      complete(origin)
    },
    onSettled: () => {
      latch.current = false
      lock(false)
    },
  })
  function commit(permission?: Permission) {
    if (latch.current) return
    latch.current = true
    lock(true)
    send.mutate(permission)
  }
  if (review)
    return (
      <TrialReview
        input={review}
        pending={send.isPending}
        error={send.error}
        submit={commit}
        back={() => {
          check(null)
          send.reset()
        }}
      />
    )
  return (
    <>
      <DialogBody className="min-h-0 overflow-y-auto">
        <fieldset disabled={send.isPending} className="mu-trial-stack">
          <div className="mu-slab">
            <strong>
              <Clapperboard aria-hidden />
              {data.project.title} ·{' '}
              {tx('revision', { n: data.revision.number })}
            </strong>
            <ChoiceRow
              uses={choices.map((c) => c.use)}
              names={choices.map((c) => c.name)}
            />
          </div>
          <ModelPicker
            label={text('daModel')}
            options={allowed(models, 'ideas')}
            value={model}
            empty={text('daLocal')}
            change={plan}
          />
          <Problem reason={catalog.error} />
          {model && (
            <Label className="block min-w-0">
              {tx('aim')}
              <Textarea
                rows={3}
                maxLength={1200}
                value={prompt}
                onChange={(e) => edit(e.target.value)}
                aria-invalid={prompt.length > 1200}
                className="mt-space-xs"
              />
              <small>{prompt.length} / 1200</small>
            </Label>
          )}
          <small>{tx(model ? 'stageText' : 'stageLocal')}</small>
          {scope.arc && (
            <Label className="mu-auto">
              <Checkbox
                checked={scope.arc.auto_trial}
                onCheckedChange={(v) =>
                  set({
                    ...scope,
                    arc: { ...scope.arc!, auto_trial: v === true },
                  })
                }
              />
              {tx('autoTrial')}
            </Label>
          )}
          <div className="mu-range">
            <strong>{tx('chooseTargets')}</strong>
            <small>
              {tx('shots', {
                n: scope.targets.length,
                r: scope.references.length,
              })}
            </small>
          </div>
          {!trial.items.length && <p>{tx('noShots')}</p>}
          {trial.items.map(({ row, scene, issue }) => {
            const role = roleOf(scope, row.id)
            return (
              <div key={row.id} className="mu-seat" data-state={role}>
                <div className="mu-shot">
                  {row.asset && (
                    <span className="mu-cover">
                      <Poster asset={row.asset} space={space} />
                    </span>
                  )}
                  <div>
                    <strong>
                      {row.number} · <bdi>{row.name}</bdi>
                    </strong>
                    {scene && scene !== row.name && <small>{scene}</small>}
                    {issue && (
                      <small>
                        {row.locked && <LockKeyhole aria-hidden />}
                        {text(issue)}
                      </small>
                    )}
                  </div>
                </div>
                <SegmentedControl<Role>
                  size="sm"
                  aria-label={row.name || tx('clip', { n: row.number })}
                  value={role}
                  options={(['edit', 'reference', 'outside'] as const).map(
                    (k) => ({
                      value: k,
                      label: tx(
                        k === 'edit'
                          ? k
                          : k === 'outside'
                            ? 'skip'
                            : 'readOnly',
                      ),
                      disabled: !trial.set(scope, row.id, k),
                    }),
                  )}
                  onValueChange={(k) =>
                    set(trial.set(scope, row.id, k) ?? scope)
                  }
                />
              </div>
            )
          })}
        </fieldset>
      </DialogBody>
      {send.error && <Problem reason={send.error} />}
      <DialogFooter className="flex-wrap">
        {problem && <small className="me-auto">{text(problem)}</small>}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={send.isPending}
          onClick={back}
        >
          {tx('back')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={
            !!problem || send.isPending || (!!model && prompt.length > 1200)
          }
          onClick={() => commit()}
        >
          {tx('reviewCut')}
          <ChevronRight />
        </Button>
      </DialogFooter>
    </>
  )
}

export function TrialDraft(props: Props) {
  const {
    space: { owner, pid },
    bid,
    caps,
  } = props
  const task = useQuery({
    queryKey: keyOf(owner, pid, bid),
    queryFn: ({ signal }) => creative.open(pid, bid, signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: 'always',
    gcTime: 0,
  })
  const data = task.isFetchedAfterMount ? task.data : undefined
  const arc = !!(caps.sequence && data?.revision.document.clips.length)
  const positions = useQuery({
    enabled: arc,
    queryKey: ['creative', owner, 'continuity', pid, data?.revision.id],
    queryFn: ({ signal }) =>
      continuity.index(pid, data!.revision.id, data!.revision.document, signal),
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  })
  const tx = useSkillText()
  const error = task.error ?? positions.error
  if (error || !data || (arc && !positions.data))
    return (
      <DialogBody>
        {error ? (
          <Problem reason={error}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={props.back}
            >
              {tx('back')}
            </Button>
          </Problem>
        ) : (
          <output>{tx('busy')}</output>
        )}
      </DialogBody>
    )
  return (
    <Draft
      key={data.revision.id}
      {...props}
      data={data}
      index={arc ? positions.data : undefined}
    />
  )
}
