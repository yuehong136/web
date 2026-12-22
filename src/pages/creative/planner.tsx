import { useState, useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Sparkles } from 'lucide-react'
import { newId } from '@/api/creative'
import { jobs, pending, type Plan, type Receipt } from '@/api/creative-jobs'
import type { Asset } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { getCurrentLanguage } from '@/locales/i18n'
import { Problem, useText } from './common'
import { isDirty } from './desk'
import { Poster, useVisible } from './media'
import { useDesk, useSession, useJobs, useTimeline } from './session'
import { Activity, SaveFirst, useRequest } from './receipts'
import { Proposal } from './proposal'
import { timecode, type Segment } from './timeline'

type Intent = { body: Plan; key: string; label: string; max: number }
type Mode = 'replace' | 'append'
export function eligible(a: Asset, target?: Segment) {
  if (a.kind === 'audio') return false
  if (!target) return true
  return (
    !target.clip.locked &&
    a.id !== target.asset?.id &&
    (a.kind !== 'video' || a.properties.frames >= target.clip.frames)
  )
}

function Pick({
  asset,
  disabled,
  selected,
  toggle,
}: {
  asset: Asset
  selected: boolean
  disabled: boolean
  toggle: () => void
}) {
  const space = useSession()
  const { ref, visible } = useVisible<HTMLDivElement>()
  const tx = useText()
  const uid = useId()
  return (
    <div ref={ref} className="cs-pick" data-current={selected}>
      <Checkbox
        id={uid}
        disabled={disabled}
        checked={selected}
        onCheckedChange={toggle}
        aria-label={asset.name}
      />
      <Label htmlFor={uid} className="cs-pick-label">
        <span className="cs-entry-poster">
          {visible && <Poster asset={asset} space={space} />}
        </span>
        <span className="truncate" title={asset.name}>
          {asset.name}
        </span>
        <span className="cs-muted">
          {asset.kind === 'video'
            ? timecode(asset.properties.frames).slice(3)
            : tx('image')}
        </span>
      </Label>
    </div>
  )
}
function Suggestion({ job, expand }: { job: Receipt; expand: boolean }) {
  const [open, set] = useState(expand)
  const tx = useText()
  const sum = job.items.reduce((n, i) => n + i.frames, 0)
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {tx(open ? 'closeCards' : 'openCards')} · {timecode(sum)}
      </Button>
      <div hidden={!open}>
        <Proposal
          initial={job.items}
          revision={job.revision_id}
          target={job.clip_id}
        />
      </div>
    </>
  )
}
export function Planner({ save }: { save: () => void }) {
  const tx = useText()
  const { caps, owner, store, start, data } = useSession()
  const [goal, describe] = useState(start?.goal ?? '')
  const [mode, change] = useState<Mode>('append')
  const [sources, pick] = useState<string[]>([])
  const [model, choose] = useState('')
  const [intent, confirm] = useState<Intent>()
  const submit = useRequest()
  const recent = useJobs()
  const active = recent.data?.find((j) => j.kind === 'plan' && !j.motion)
  const isBusy = recent.data?.some((j) => j.kind === 'plan' && pending(j))
  const planners = useQuery({
    queryKey: ['creative', owner, 'planners'],
    queryFn: ({ signal }) => jobs.planners(signal),
    enabled: caps.planner,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const timeline = useTimeline()
  const base = useDesk((s) => s.base)
  const dirty = useDesk(isDirty)
  const focus = useDesk((s) => s.focus)
  const single = mode === 'replace'
  const at = single ? timeline.positions.get(focus) : undefined
  const candidates = data.assets.filter((a) => eligible(a, at))
  const ids = candidates.filter((a) => sources.includes(a.id)).map((a) => a.id)
  const options = planners.data?.items ?? []
  const using = options.find((x) => x.id === model) ?? options[0]
  const blocked =
    !using ||
    !goal.trim() ||
    dirty ||
    !!isBusy ||
    recent.isLoading ||
    recent.isError ||
    (single && (!at || at.clip.locked || !ids.length))
  const uid = useId()
  const attempt = () => {
    if (blocked || !using || !planners.data) return
    const body: Plan = {
      model_id: using.id,
      goal: goal.trim(),
      revision_id: base.id,
      language: getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
      clip_id: at?.clip.id ?? null,
      assets: ids,
      confirm_one_call: true,
    }
    const last = submit.variables
    const reuse =
      submit.isError &&
      last &&
      'kind' in last &&
      last.kind === 'plan' &&
      JSON.stringify(last.body) === JSON.stringify(body)
    confirm({
      body,
      key: reuse ? last.key : newId(),
      label: using.name + ' · ' + using.instance,
      max: planners.data.max_output,
    })
  }
  return (
    <div className="cs-form">
      {caps.planner && planners.isLoading ? (
        <output>{tx('loading')}</output>
      ) : using ? (
        <div className="cs-form">
          <SegmentedControl
            size="sm"
            aria-label={tx('plan')}
            value={mode}
            onValueChange={change}
            options={[
              { value: 'append', label: tx('buildCut') },
              { value: 'replace', label: tx('oneChange') },
            ]}
          />
          {single &&
            (at && !at.clip.locked ? (
              <div className="cs-notice">
                <strong>{tx('viewTarget', { title: at.shot.title })}</strong>
                <p>{tx('feedbackOnly')}</p>
              </div>
            ) : (
              <p className="cs-muted">{tx('noTarget')}</p>
            ))}
          <Label htmlFor={uid}>{tx('planGoal')}</Label>
          <Textarea
            id={uid}
            value={goal}
            onChange={(e) => describe(e.target.value)}
            maxLength={1800}
            rows={4}
            placeholder={tx('planPlaceholder')}
          />
          <Select value={using.id} onValueChange={choose}>
            <SelectTrigger aria-label={tx('model')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name} · {m.instance}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="cs-line">
            <strong>{tx('sendMetadata', { n: ids.length })}</strong>
          </div>
          <p className="cs-muted">
            {tx(single ? 'candidateRequired' : 'metadataHelp')}
          </p>
          {!!candidates.length && (
            <div className="cs-picks">
              {candidates.map((a) => (
                <Pick
                  key={a.id}
                  asset={a}
                  disabled={ids.length >= 24 && !ids.includes(a.id)}
                  selected={ids.includes(a.id)}
                  toggle={() =>
                    pick(
                      ids.includes(a.id)
                        ? ids.filter((x) => x !== a.id)
                        : [...ids, a.id],
                    )
                  }
                />
              ))}
            </div>
          )}
          <SaveFirst save={save} />
          <Button
            disabled={blocked}
            loading={submit.isPending}
            onClick={attempt}
          >
            <Sparkles />
            {tx('askOnce')}
          </Button>
          {isBusy && <output className="cs-muted">{tx('newPlanHint')}</output>}
          {submit.isError && (
            <>
              <Problem reason={submit.error} />
              <p className="cs-muted">{tx('planHeld')}</p>
            </>
          )}
        </div>
      ) : (
        <>
          <p className="cs-muted">{tx('noPlanner')}</p>
          <Problem reason={planners.error} />
          <Button
            size="sm"
            variant="outline"
            onClick={() => store.getState().inspect('recipe', true)}
          >
            {tx('manualOrder')}
            <ArrowRight />
          </Button>
        </>
      )}
      <Activity plans>
        {(job) => (
          <Suggestion
            job={job}
            expand={job.id === active?.id && job.revision_id === base.id}
          />
        )}
      </Activity>
      {intent && (
        <ConfirmDialog
          open
          title={tx('approvePlan')}
          description={tx('planConsent', {
            n: intent.body.assets.length,
            model: intent.label,
          })}
          onOpenChange={(open) => {
            if (!open) confirm(undefined)
          }}
          pending={submit.isPending}
          confirmLabel={tx('sendOnce')}
          onConfirm={() => {
            if (
              !submit.isPending &&
              !blocked &&
              base.id === intent.body.revision_id
            ) {
              submit.mutate({
                kind: 'plan',
                key: intent.key,
                body: intent.body,
              })
            }
            confirm(undefined)
          }}
        >
          <p className="cs-muted">{tx('planCharge', { n: intent.max })}</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
