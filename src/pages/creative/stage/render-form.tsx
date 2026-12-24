import { useEffect, useRef, useState } from 'react'
import { Clapperboard, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import type { Bake } from '@/api/creative-stage'
import { pending } from '@/api/creative-jobs'
import { useDesk, useSession, useJobs } from '@/pages/creative/session'
import { SaveFirst } from '@/pages/creative/receipts'
import { Problem, Tool, useText } from '@/pages/creative/common'
import { isDirty } from '@/pages/creative/desk'
import { chosen, conflict, outputSize } from '@/pages/creative/stage/direction'
import type { Submit } from '@/pages/creative/stage/use-submission'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { Menu } from '@/pages/creative/stage/fields'

const qualities = ['review', 'fine'] as const
export function RenderForm({ s, submit }: { s: Stage; submit: Submit }) {
  const tx = useText(),
    { data } = useSession()
  const recent = useJobs()
  const dirty = useDesk(isDirty)
  const [intent, confirm] = useState<Bake | null>(null)
  const { quality, rate } = submit
  const [method, assign] = useState('')
  const engine = s.config
  const plan = s.active?.job
  const pinned =
    plan?.directive && plan.directive.tool !== 'draft_motion' ? plan : null
  const mismatch =
    pinned && engine ? conflict(pinned, engine, s.take.rig) : null
  const retryKey = mismatch ? pinned?.id : undefined
  const attempted = useRef<string | null>(null)
  const { refetch } = s.catalog
  useEffect(() => {
    if (!retryKey || attempted.current === retryKey) return
    attempted.current = retryKey
    void refetch({ cancelRefetch: false })
  }, [refetch, retryKey])
  const reload = (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void s.catalog.refetch()}
      disabled={s.catalog.isFetching}
    >
      <RefreshCw />
      {tx('pgLoadSkills')}
    </Button>
  )
  if (s.catalog.isLoading) return <output>{tx('loading')}</output>
  if (s.catalog.isError || !engine || !s.source) {
    const unavailable =
      s.catalog.data?.available === false ? s.catalog.data.reason : null
    return (
      <>
        <Problem reason={s.catalog.error ?? unavailable} />
        <p className="pg-help">{tx(engine ? 'pgNoSkill' : 'pgNoEngine')}</p>
        {reload}
      </>
    )
  }
  const actor = s.source
  const methods = engine.choices.filter((c) => c.rigs.includes(s.take.rig))
  const skill = pinned
    ? chosen(pinned, engine, s.take.rig)
    : method
      ? methods.find((c) => c.pin.version_id === method)
      : methods[0]
  const busy = recent.data?.some((j) => j.kind !== 'plan' && pending(j))
  const long = s.frames > engine.max_frames
  const off =
    s.locked ||
    !!s.duo ||
    !s.saved ||
    dirty ||
    recent.isPending ||
    recent.isError ||
    busy ||
    long
  const body: Bake | null =
    !off && skill
      ? {
          revision_id: data.revision.id,
          clip_id: s.id,
          source: s.take,
          pin: skill.pin,
          asset: actor.asset,
          ...(pinned ? { plan_id: pinned.id } : {}),
          quality,
          approve: true,
        }
      : null
  const retry = body && submit.same({ kind: 'bake', body })
  const valid = body && JSON.stringify(body) === JSON.stringify(intent)
  const dims = outputSize(data.revision.document.format, quality)
  const header = 'Blender ' + engine.engine + ' · Cycles'
  return (
    <>
      <div className="pg-row">
        <h4>{tx('pgRenderTitle')}</h4>
        <div className="pg-push" />
        <code>{tx('pgFrames', { n: s.frames })}</code>
        <Tool
          label={tx('checkActivity')}
          onClick={() => void recent.refetch({ cancelRefetch: false })}
          disabled={recent.isFetching}
        >
          <RefreshCw />
        </Tool>
      </div>
      <div className="pg-setting">
        <span>{tx('pgQuality')}</span>
        <Menu
          label={tx('pgQuality')}
          value={quality}
          items={qualities}
          format={(v) =>
            tx(v === 'fine' ? 'pgFine' : 'pgReview') +
            ' · ' +
            outputSize(data.revision.document.format, v)
          }
          onChange={rate}
        />
        <span>{tx(pinned ? 'pgAgentStep' : 'pgUserStep')}</span>
        {!!methods.length && (
          <Menu
            label={tx('pgAssigned')}
            items={methods.map((m) => m.pin.version_id)}
            value={skill?.pin.version_id ?? ''}
            disabled={!!pinned || methods.length === 1}
            format={(v) => methods.find((c) => c.pin.version_id === v)!.name}
            onChange={assign}
          />
        )}
      </div>
      {skill ? (
        <div className="pg-help">
          {header} · {actor.rig} · {tx(s.active ? 'pgAfter' : 'pgSelected')}
        </div>
      ) : (
        <>
          {s.catalog.isFetching ? (
            <output>{tx('pgRecheck')}</output>
          ) : (
            <>
              {mismatch === 'pgEngineChanged' ? (
                <p className="pg-help">{tx(mismatch)}</p>
              ) : (
                <Problem reason={mismatch ?? 'performance_skill_changed'} />
              )}
              {reload}
            </>
          )}
        </>
      )}
      <SaveFirst save={s.save} />
      {long && (
        <p className="pg-help">{tx('pgTooMany', { n: engine.max_frames })}</p>
      )}
      {busy && <output>{tx('job_busy')}</output>}
      <Button
        size="sm"
        onClick={() => {
          s.pause()
          confirm(body)
        }}
        disabled={!body || submit.pending}
        loading={submit.pending}
      >
        <Clapperboard />
        {tx(retry ? 'pgRetrySame' : s.active ? 'pgDoRender' : 'pgStart')}
      </Button>
      <Problem reason={submit.error} />
      {intent && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) confirm(null)
          }}
          confirmDisabled={!valid}
          title={tx('pgRenderTitle')}
          pending={submit.pending}
          description={tx('pgLimit')}
          confirmLabel={tx(retry ? 'pgRetrySame' : 'pgStart')}
          onConfirm={() => {
            if (valid && !submit.pending) {
              submit.send({ kind: 'bake', body: intent })
              confirm(null)
            }
          }}
        >
          <div className="pg-terms">
            <h4>
              {s.subject.shot.title} · {tx(s.active ? 'pgAfter' : 'pgSelected')}
            </h4>
            <p>
              {header} · {dims} · {tx('pgFrames', { n: intent.source.frames })}
            </p>
            <p>
              {tx(pinned ? 'pgAgentStep' : 'pgUserStep')} · {skill?.name} v
              {intent.pin.version} · {intent.pin.digest.slice(0, 12)}
            </p>
            <p>
              {tx('pgOrigin')} · {actor.rig} · {intent.asset.slice(0, 12)}
            </p>
            <p>{tx('pgPacks')}</p>
            {!valid && <p role="alert">{tx('pgBreak')}</p>}
          </div>
        </ConfirmDialog>
      )}
    </>
  )
}
