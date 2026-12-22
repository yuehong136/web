import { useState, useRef, useEffect, type ReactNode } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import isEqual from 'lodash/isEqual'
import { Play, ShieldCheck, RefreshCw } from 'lucide-react'
import { APIError } from '@/api/client'
import { newId } from '@/api/creative'
import {
  renders,
  type RenderChoice,
  type RenderDraft,
  type RenderPlan,
  type RenderTool,
  type RenderJob,
} from '@/api/creative-renders'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Button } from '@/components/ui/button'
import { isDirty } from './desk'
import { piece } from './character'
import { centre } from './board-geometry'
import { Problem, message, useText } from './common'
import { useDesk, useSession } from './session'
import { Details, Tools, Palette } from './render-details'
import { RenderSource, type RenderPart } from './render-source'

export function useExpired(at: number | undefined) {
  const [done, setDone] = useState<number>()
  useEffect(() => {
    if (!at) return
    const tid = window.setTimeout(
      () => setDone(at),
      Math.max(0, at * 1000 - Date.now()),
    )
    return () => window.clearTimeout(tid)
  }, [at])
  return !!at && done === at
}
const options = {
  retry: false,
  gcTime: 0,
  networkMode: 'always',
  meta: { errorFeedback: MutationErrorFeedback.Local },
} as const

export function matchesProjection(
  plan: RenderPlan,
  tool: RenderTool,
  parts: RenderPart[],
  format: string,
  selected: string,
) {
  const input = plan.input
  const focus = parts.findIndex((p) => p.layer.id === selected)
  const clip = tool.profile === 'remotion'
  return (
    plan.case.profile === tool.profile &&
    format === input.format &&
    focus >= 0 &&
    (clip ? 0 : focus) === input.focus &&
    isEqual(
      input.layers,
      (clip ? [parts[focus]] : parts).map(({ layer: l }) => ({
        x: l.x,
        y: l.y,
        width: l.width,
        height: l.height,
        pivot: l.pivot ?? centre,
      })),
    )
  )
}

type Pick = { tool?: string; layer?: string; color: RenderChoice['palette'] }
type Props = {
  tools: RenderTool[]
  proof: ReactNode
  parts: RenderPart[]
  choice: Pick
  update: (p: Pick) => void
  started: (job: RenderJob) => void
  refresh: () => void
}
export type RenderPick = Pick

export function RenderSetup({
  tools,
  proof,
  parts,
  choice,
  update,
  started,
  refresh,
}: Props) {
  const tx = useText()
  const space = useSession()
  const base = useDesk((s) => s.base)
  const locked = useDesk((s) => isDirty(s) || s.committing)
  const requested = tools.find((t) => t.pin.version_id === choice.tool)
  const suggestedPart = requested?.profile === 'remotion' ? 'astrolabe' : 'hand'
  const layer =
    parts.find((p) => p.layer.id === choice.layer) ??
    (!choice.layer && requested
      ? parts.find((p) => piece(p.asset) === suggestedPart)
      : undefined) ??
    parts[0]
  const suggest = (p: RenderPart) => {
    const profile = piece(p.asset) === 'astrolabe' ? 'remotion' : 'python'
    return tools.find((t) => t.profile === profile) ?? tools[0]
  }
  // A catalogue refresh may remove the default tool. Do not switch an open approval.
  const [suggested, pin] = useState(() => suggest(layer).pin.version_id)
  const chosen = tools.find(
    (t) => t.pin.version_id === (choice.tool ?? suggested),
  )
  const tool = chosen ?? suggest(layer)
  const missingLayer =
    !!choice.tool && !!choice.layer && layer.layer.id !== choice.layer
  const gone = !chosen || missingLayer
  const rid = base.id
  const [key, request] = useState(newId)
  const [unknown, remember] = useState<string>()
  const ref = useRef(false)
  const draft: RenderDraft = {
    pid: space.pid,
    bid: base.branch_id,
    revision: rid,
    key,
    choice: { pin: tool.pin, layer_id: layer.layer.id, palette: choice.color },
  }
  const preview = useQuery({
    queryKey: ['creative', space.owner, 'render-draft', draft],
    queryFn: async ({ signal }) => {
      const result = await renders.preview(draft, signal)
      if (
        !matchesProjection(
          result,
          tool,
          parts,
          base.document.board.format,
          layer.layer.id,
        )
      )
        throw new APIError(409, 'CHANGED', 'render_approval_changed')
      return result
    },
    enabled: !locked && !gone,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  })
  const plan = preview.data
  const expired = useExpired(plan?.expires)
  const launch = useMutation({
    ...options,
    mutationFn: async (approved: RenderPlan) => {
      const state = space.store.getState()
      if (
        isDirty(state) ||
        state.committing ||
        state.base.id !== draft.revision
      )
        throw new APIError(412, 'CHANGED', 'revision_changed')
      try {
        return await renders.start(draft, approved)
      } catch (error) {
        if (
          error instanceof APIError &&
          error.status > 0 &&
          error.status < 500 &&
          error.status !== 408
        )
          throw error
        try {
          return await renders.read(draft, approved.id)
        } catch {
          remember(approved.id)
          throw new APIError(503, 'UNCERTAIN', 'xrReceiptLost')
        }
      }
    },
    onSuccess: started,
    onSettled: () => {
      ref.current = false
    },
  })
  const find = useMutation({
    ...options,
    mutationFn: (id: string) => renders.read(draft, id),
    onSuccess: started,
  })
  const failure = launch.error ?? preview.error
  const stale = message(failure) === 'revision_changed'
  const hasHistory = useDesk((s) => !!(s.past.length || s.future.length))
  const reload = useMutation({
    ...options,
    mutationFn: async () => {
      const state = space.store.getState()
      if (isDirty(state) || state.committing || state.base.id !== base.id)
        throw new APIError(412, 'STALE', 'revision_changed')
      await space.reload()
    },
    onSuccess: () => {
      if (space.team.active) void space.team.refresh()
      refresh()
    },
  })
  const disabled = launch.isPending || !!unknown || reload.isPending
  const reset = (next: Partial<Pick>) => {
    if (disabled) return
    request(newId())
    launch.reset()
    if (next.layer || gone)
      pin(
        suggest(parts.find((p) => p.layer.id === next.layer) ?? layer).pin
          .version_id,
      )
    update({ ...choice, layer: layer.layer.id, ...next })
  }
  const clip = tool.profile === 'remotion'
  const paragraph = clip
    ? tool.name === 'lan-orrery'
      ? 'xrPropHint'
      : 'xrOtherHint'
    : 'xrMapHint'
  return (
    <div className="csr-columns">
      <RenderSource
        proof={proof}
        item={layer}
        parts={parts}
        pick={(id) => reset({ layer: id })}
        disabled={disabled}
      />
      <div className="csr-aside">
        <div className="csr-controls">
          <Tools
            tools={tools}
            item={tool}
            pick={(t) => reset({ tool: t.pin.version_id })}
            disabled={disabled}
          />
          <Palette
            value={choice.color}
            change={(color) => reset({ color })}
            disabled={disabled}
          />
          <div className="csr-note">
            <span>{tx(paragraph, { n: parts.length })}</span>
            <p>
              <ShieldCheck aria-hidden />
              {tx('xrPrivacy')}
            </p>
          </div>
          {plan && !locked && !gone && (
            <Details tool={tool} plan={plan} environment={plan.environment} />
          )}
        </div>
        <div className="csr-actions">
          {locked ? (
            <output>{tx('xrDirty')}</output>
          ) : unknown ? (
            <>
              <p role="alert">{tx('xrReceiptLost')}</p>
              <Problem reason={find.error} />
              <Button
                disabled={find.isPending}
                onClick={() => find.mutate(unknown)}
              >
                {tx('xrCheck')}
              </Button>
            </>
          ) : stale ? (
            <>
              {reload.error ? (
                <Problem reason={reload.error} />
              ) : (
                <output>{tx('xrNewBoard')}</output>
              )}
              {hasHistory && <small>{tx('xrUndoLoss')}</small>}
              <Button disabled={disabled} onClick={() => reload.mutate()}>
                <RefreshCw />
                {tx('reopen')}
              </Button>
            </>
          ) : gone || expired || failure ? (
            <>
              <Problem
                reason={
                  missingLayer
                    ? 'render_layer_missing'
                    : gone
                      ? 'render_skill_changed'
                      : (failure ?? 'render_approval_changed')
                }
              />
              <Button
                variant="outline"
                onClick={() => {
                  reset(gone ? { tool: undefined, layer: layer.layer.id } : {})
                  refresh()
                }}
              >
                <RefreshCw />
                {tx('xrAgain')}
              </Button>
            </>
          ) : (
            <>
              {plan && (
                <small>
                  {tx('xrBound', { s: plan.seconds, m: plan.retention / 60 })}
                </small>
              )}
              <Button
                disabled={!plan || launch.isPending}
                onClick={() => {
                  if (
                    !plan ||
                    ref.current ||
                    launch.isPending ||
                    plan.expires * 1000 <= Date.now()
                  )
                    return
                  ref.current = true
                  launch.mutate(plan)
                }}
              >
                <Play aria-hidden />
                {!plan
                  ? tx('xrReview')
                  : launch.isPending
                    ? tx('xrSubmitting')
                    : tx(clip ? 'xrRenderFilm' : 'xrRenderPng')}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
