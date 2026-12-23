import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Footprints,
  Hand,
  Drama,
} from 'lucide-react'
import { jobs, pending, type Plan } from '@/api/creative-jobs'
import type { StageChoice } from '@/api/creative-stage'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Textarea } from '@/components/ui/textarea'
import { MethodSet } from '@/components/skill-use/method-readable'
import { useDisclosure } from '@/components/skill-use/model'
import { getCurrentLanguage } from '@/locales/i18n'
import { message, Problem, Tool, useText } from '@/pages/creative/common'
import { SaveFirst } from '@/pages/creative/receipts'
import { useSession, useJobs, useDesk } from '@/pages/creative/session'
import { isDirty } from '@/pages/creative/desk'
import { jointsAtCut } from '@/pages/creative/stage/junctions'
import { FPS } from '@/pages/creative/timeline'
import { motionTarget, spanForGrip } from '@/pages/creative/stage/motion-ops'
import {
  CueFields,
  CueHint,
  cueChoices,
  cueFor,
} from '@/pages/creative/stage/director-cue'
import { DollyCard } from '@/pages/creative/stage/dolly-card'
import { dollyPlan } from '@/pages/creative/stage/dolly'
import { Menu } from '@/pages/creative/stage/fields'
import { laneName } from '@/pages/creative/stage/axes'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Submit } from '@/pages/creative/stage/use-submission'
import {
  type Brief,
  bounds,
  targets,
  possible,
  makePlan,
} from '@/pages/creative/stage/direction'

function GuideSelection({
  s,
  options,
  skills,
  selected,
  change,
}: {
  s: Stage
  options: StageChoice[]
  skills: StageChoice[]
  selected?: string[]
  change: (ids?: string[]) => void
}) {
  const tx = useText()
  const ids = selected ?? skills.map((c) => c.pin.version_id)
  return (
    <div className="pg-stack">
      <div className="pg-row">
        <strong>{tx('pgAssigned')}</strong>
        <span className="pg-push" />
        <span>{skills.length > 1 ? tx('pgDiscover') : null}</span>
        <Tool
          label={tx('pgLoadSkills')}
          disabled={s.catalog.isFetching}
          onClick={() => {
            change(undefined)
            void s.catalog.refetch()
          }}
        >
          <RefreshCw />
        </Tool>
      </div>
      <div className="pg-methods">
        {options.map((c) => {
          const key = c.pin.version_id
          const picked = ids.includes(key)
          return (
            <div className="pg-method" key={key}>
              <Checkbox
                checked={picked}
                aria-label={c.name}
                disabled={!picked && ids.length >= 4}
                onCheckedChange={(v) =>
                  change(v ? [...ids, key] : ids.filter((id) => id !== key))
                }
              />
              <details>
                <summary>
                  <span>{c.name}</span> <code>v{c.pin.version}</code>
                </summary>
                <p>{c.description}</p>
                <code>{c.pin.digest.slice(0, 12)}</code>
              </details>
            </div>
          )
        })}
      </div>
      {!skills.length && <p className="pg-help">{tx('pgCheckPin')}</p>}
    </div>
  )
}

export function Director({
  s,
  brief: b,
  revise,
  submit,
}: {
  s: Stage
  brief: Brief
  revise: (patch: Partial<Brief>) => void
  submit: Submit
}) {
  const tx = useText()
  const { owner, caps, data } = useSession()
  const recent = useJobs()
  const dirty = useDesk(isDirty)
  const [intent, confirm] = useState<Plan | null>(null)
  const planners = useQuery({
    queryKey: ['creative', owner, 'planners'],
    queryFn: ({ signal }) => jobs.planners(signal),
    enabled: caps.planner,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const models = planners.data?.items ?? []
  const match =
    models.find((m) => m.id === b.model) ?? (!b.model ? models[0] : undefined)
  const methods =
    s.config?.choices.filter((m) => m.rigs.includes(s.current.rig)) ?? []
  const skills = possible(methods, b.methods)
  const selected = skills.map((c) => ({
    pin: c.pin,
    files: [],
    implicit: false,
  }))
  const disclosure = useDisclosure('studio', intent?.blender ? selected : [])
  const mode = motionTarget(b.target)
  const ready = !!(s.source && s.config)
  const holdSpan = spanForGrip(s.current, s.subject.start)
  const modes = targets.filter((t) => {
    if (t === 'pgDolly')
      return t === b.target || !!(s.source && s.frames <= 144)
    if (t === b.target) return true
    if (t === 'pgRetime') return ready && !!holdSpan
    if (t === 'pgWalkAI')
      return (
        ready && !!s.config?.locomotion && s.frames >= 60 && s.frames <= 144
      )
    if (t === 'pgSequence') return ready && s.frames >= 36 && s.frames <= 144
    return true
  })
  const explain =
    mode === 'locomotion'
      ? 'pgWalkScope'
      : mode === 'retime'
        ? 'pgHandScope'
        : 'pgBlockScope'
  function direct(target: Brief['target'], sample = false) {
    const task = motionTarget(target)
    if (task === 'retime' && holdSpan) s.mark({ id: s.id, ...holdSpan })
    else if (task) s.mark(null)
    const g = s.current.contacts?.grasp
    const delay = g ? Math.min(6, g.end - g.lift - 1) : 6
    const auto = sample && (!b.text.trim() || b.text === b.example)
    const canFace = s.current.prop === 'left' || s.current.prop === 'right'
    const cue =
      auto && canFace && (task === 'sequence' || task === 'locomotion')
        ? cueFor(task === 'sequence' ? 'collect' : 'approach', s.frames)
        : undefined
    const example = auto
      ? tx(
          task === 'locomotion'
            ? canFace
              ? 'pgWalkPrompt'
              : 'pgFreeWalkPrompt'
            : task === 'retime'
              ? delay > 0
                ? 'pgDelayPrompt'
                : 'pgEarlyPrompt'
              : canFace
                ? 'pgExactTouch'
                : 'pgFreeBlockPrompt',
          {
            n:
              cue?.touch ??
              (delay > 0
                ? delay
                : Math.max(1, Math.min(6, g ? g.touch - g.start - 1 : 1))),
          },
        )
      : undefined
    revise({ target, cue, ...(example ? { text: example, example } : {}) })
  }
  const allowed = bounds(s.current, b.target, s.lane, s.selected)
  const options = cueChoices(s.current, mode, allowed)
  const cue = mode === 'sequence' || mode === 'locomotion' ? b.cue : undefined
  const impossible =
    !!cue &&
    (!options.includes(cue.action) ||
      (cue.touch !== undefined && cue.touch > s.frames - 9))
  const format = useDesk((v) => v.doc.format)
  const dolly =
    b.target === 'pgDolly'
      ? dollyPlan(s.current, s.selected, format, s.source?.asset, s.scan)
      : undefined
  const span = tx('pgSpan', {
    start: s.selected?.start ?? 0,
    end: (s.selected?.end ?? s.frames) - 1,
  })
  const second =
    s.selected &&
    s.selected.end - s.selected.start === FPS &&
    (s.subject.start + s.selected.start) % FPS === 0
      ? tx('pgSelection', { n: (s.subject.start + s.selected.start) / FPS + 1 })
      : ''
  const busy = recent.data?.some((j) => j.kind === 'plan' && pending(j))
  const tooLong = s.config && s.frames > s.config.max_frames
  const missing = !!s.config && !s.source
  const blocked =
    impossible ||
    (mode === 'locomotion' && !s.config?.locomotion) ||
    !!dolly?.blocked ||
    !s.saved ||
    dirty ||
    !s.editable ||
    recent.isPending ||
    recent.isError ||
    busy ||
    s.catalog.isLoading ||
    s.catalog.isError ||
    missing ||
    tooLong
  const body =
    !blocked && match
      ? makePlan(
          {
            revision_id: data.revision.id,
            model_id: match.id,
            goal: b.text,
            clip_id: s.id,
            language: getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
          },
          s.current,
          s.selected,
          allowed,
          s.source ? { skills, asset: s.source.asset } : undefined,
          dolly?.guide,
          mode,
          cue,
        )
      : null
  const identical = body && JSON.stringify(intent) === JSON.stringify(body)
  const consent =
    !!identical &&
    (!intent?.blender || !!(disclosure.data && !disclosure.isFetching))
  const retry = body && submit.same({ kind: 'plan', body })
  if (planners.isLoading || s.catalog.isLoading)
    return <output>{tx('loading')}</output>
  if (!models.length || !caps.planner)
    return (
      <>
        <p>{tx('noPlanner')}</p>
        <Problem reason={planners.error} />
        {caps.planner && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void planners.refetch()}
          >
            {tx('retry')}
          </Button>
        )}
      </>
    )
  return (
    <>
      <div className="pg-row">
        <h4 className="pg-ellip">{s.subject.shot.title || tx('pgAgent')}</h4>
        <div className="pg-push" />
        <code>{second || tx('pgFrames', { n: s.frames })}</code>
      </div>
      {ready && s.frames <= 144 && s.frames >= 36 && (
        <fieldset
          className="pg-direct-options"
          aria-label={tx('pgMotionTools')}
        >
          {modes.includes('pgWalkAI') && (
            <button
              type="button"
              aria-pressed={b.target === 'pgWalkAI'}
              onClick={() => direct('pgWalkAI', true)}
            >
              <Footprints />
              {tx('pgNewWalk')}
            </button>
          )}
          <button
            type="button"
            aria-pressed={b.target === 'pgSequence'}
            onClick={() => direct('pgSequence', true)}
          >
            <Drama />
            {tx('pgNewBlock')}
          </button>
          {holdSpan && (
            <button
              type="button"
              aria-pressed={b.target === 'pgRetime'}
              onClick={() => direct('pgRetime', true)}
            >
              <Hand />
              {tx('pgShiftGrip')}
            </button>
          )}
        </fieldset>
      )}
      <div className="pg-brief">
        <Textarea
          aria-label={tx('pgAim')}
          value={b.text}
          maxLength={1800}
          rows={3}
          placeholder={tx(dolly ? 'pgDollyExample' : 'pgPrompt')}
          onChange={(e) => revise({ text: e.target.value })}
        />
        <Menu
          items={models.map((m) => m.id)}
          label={tx('model')}
          value={match?.id ?? ''}
          format={(id) => {
            const m = models.find((m) => m.id === id)!
            return m.name + ' · ' + m.instance
          }}
          onChange={(model) => revise({ model })}
        />
      </div>
      <div className="pg-setting">
        <span>{tx('pgTarget')}</span>
        <Menu
          items={modes}
          label={tx('pgTarget')}
          value={b.target}
          format={(v) =>
            v === 'pgOnly' ? tx(v) + ' · ' + tx(laneName(s.lane)) : tx(v)
          }
          onChange={(target) => direct(target)}
        />
        {(options.length > 0 || cue) && (
          <CueFields
            frames={s.frames}
            cue={cue}
            items={options}
            revise={(next) => {
              const changingSample = !!b.example && b.text === b.example
              const example =
                next?.action === 'collect' && next.touch !== undefined
                  ? tx('pgExactTouch', { n: next.touch })
                  : next?.action === 'approach'
                    ? tx('pgWalkPrompt')
                    : ''
              revise({
                cue: next,
                ...(changingSample && next ? { text: example, example } : {}),
              })
            }}
          />
        )}
      </div>
      {impossible && <p className="pg-flag">{tx('pgCueUnavailable')}</p>}
      {mode && <p className="pg-help">{tx(explain)}</p>}
      {!allowed.length ? (
        <p className="pg-flag">
          {tx(
            mode === 'locomotion'
              ? 'pgWalkNeeds'
              : mode === 'retime'
                ? 'pgHandNeeds'
                : 'pgNoTracks',
          )}
        </p>
      ) : (
        <details className="pg-limit">
          <summary>
            {span} · {tx('pgExact', { n: allowed.length })}
          </summary>
          <p>{allowed.map((k) => tx(laneName(k))).join(' · ')}</p>
          {!!s.current.pins.length && (
            <p>
              {tx('pgPinTitle')} ·{' '}
              {s.current.pins.map((k) => tx(laneName(k))).join(' · ')}
            </p>
          )}
        </details>
      )}
      {!!allowed.length && dolly && <DollyCard check={dolly} s={s} />}
      <Problem reason={s.catalog.error ?? recent.error ?? submit.error} />
      <SaveFirst save={s.save} />
      {busy && <output>{tx('newPlanHint')}</output>}
      {tooLong && <p>{tx('pgTooMany', { n: s.config!.max_frames })}</p>}
      {methods.length ? (
        <GuideSelection
          s={s}
          options={methods}
          skills={skills}
          selected={b.methods}
          change={(v) => revise({ methods: v })}
        />
      ) : (
        <p className="pg-help">{tx(s.config ? 'pgNoSkill' : 'pgNoEngine')}</p>
      )}
      <div className="pg-submit">
        <Button
          size="sm"
          disabled={!body || submit.pending}
          loading={submit.pending}
          onClick={() => {
            s.pause()
            confirm(body)
          }}
        >
          <Sparkles />
          {tx(retry ? 'pgRetrySame' : s.config ? 'pgGenerate' : 'pgStandIn')}
        </Button>
      </div>
      {intent && (
        <ConfirmDialog
          open
          title={tx('pgReviewPlan')}
          description={tx('pgCall', {
            model: (match?.name ?? '') + ' · ' + (match?.instance ?? ''),
          })}
          onOpenChange={(open) => {
            if (!open) confirm(null)
          }}
          pending={submit.pending}
          confirmDisabled={!consent}
          confirmLabel={tx(retry ? 'pgRetrySame' : 'sendOnce')}
          onConfirm={() => {
            if (consent && !submit.pending) {
              submit.send({ kind: 'plan', body: intent })
              confirm(null)
            }
          }}
        >
          <div className="pg-terms">
            <strong>
              {span} · {tx('pgExact', { n: allowed.length })}
            </strong>
            {!!jointsAtCut(s.selected, s.frames).length && (
              <p>{tx('pgJoinHint')}</p>
            )}
            {intent.motion?.dolly && (
              <p>
                {tx('pgDollyConsent', {
                  n: intent.motion.dolly.minimum_cm.length,
                })}
              </p>
            )}
            {mode && (
              <p>
                {tx(explain)}{' '}
                {mode === 'locomotion' ? tx('pgNumericScope') : null}
              </p>
            )}
            {intent.motion?.cue && <CueHint cue={intent.motion.cue} />}
            <blockquote>{intent.goal}</blockquote>
            {intent.blender && (
              <>
                <p>
                  {tx('pgCallSkill')} {tx('pgMethodHint')}
                </p>
                {identical && disclosure.data ? (
                  <MethodSet
                    uses={selected}
                    values={disclosure.data.map((c) => c.context)}
                  />
                ) : identical && disclosure.error && !disclosure.isFetching ? (
                  <>
                    {message(disclosure.error) === 'timeout' ? (
                      <p role="alert">{tx('pgSkillWait')}</p>
                    ) : (
                      <Problem reason={disclosure.error} />
                    )}
                    <p>{tx('pgNoCall')}</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void disclosure.refetch({ cancelRefetch: false })
                      }
                    >
                      <RefreshCw />
                      {tx('pgReadAgain')}
                    </Button>
                  </>
                ) : identical ? (
                  <output>{tx('pgReadSkills')}</output>
                ) : null}
              </>
            )}
            {!identical && <p role="alert">{tx('pgBreak')}</p>}
            <p>
              {tx(mode === 'locomotion' ? 'pgGaitCharge' : 'planCharge', {
                n: planners.data!.max_output,
              })}
            </p>
            <div className="pg-row">
              <ShieldCheck className="size-icon-sm" />
              <span>{tx('pgPrivate')}</span>
            </div>
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}
