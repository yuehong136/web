import { useEffect, useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Columns2, X } from 'lucide-react'
import isEqual from 'lodash/isEqual'
import { APIError } from '@/api/client'
import { experience, type SkillComparison } from '@/api/creative-experience'
import type { SkillCard, SkillRequest } from '@/api/creative-recipes'
import type { Format } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Problem, useText } from './common'
import { useSession, useDesk } from './session'
import { ZoomGraph } from './skill-stage'
import type { motionPreview } from './skill-model'

type Plan = ReturnType<typeof motionPreview>
export type ComparisonMode = 'source' | 'reference' | 'preview'
type Invocation = {
  card: SkillCard
  request: SkillRequest
  format: Format
  plan: Plan
}

export function sameVersion(a: Invocation, b?: Invocation) {
  return (
    !!b &&
    a.card.id === b.card.id &&
    a.card.series_id === b.card.series_id &&
    a.card.number === b.card.number &&
    a.format === b.format &&
    isEqual(a.plan.keys, b.plan.keys) &&
    isEqual(a.plan.titles, b.plan.titles) &&
    isEqual(a.card.package, b.card.package) &&
    isEqual(a.request, b.request)
  )
}

export function proofReference(data: SkillComparison, variant: number) {
  const earlier = data.previous
  if (!earlier || 'problem' in earlier) return
  if (earlier.captions.length && !earlier.captions[variant]) return
  return {
    number: earlier.number,
    plan: {
      fits: true,
      error: undefined,
      keys: earlier.keys,
      titles: earlier.captions,
      caption: earlier.captions[variant],
    },
  }
}

function usePeek(enabled: boolean, stamp?: SkillComparison) {
  const [held, press] = useState<SkillComparison>()
  const peeking = enabled && !!stamp && held === stamp
  useEffect(() => {
    if (!enabled || !stamp) return
    function start(e: KeyboardEvent) {
      if (
        e.isComposing ||
        e.key !== '\\' ||
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.defaultPrevented ||
        !(e.target instanceof Element) ||
        e.target.closest(
          'input,textarea,select,[contenteditable=true],[role=slider],[role=combobox],[role=listbox],[role=menu]',
        ) ||
        document.querySelector(
          '[role=dialog],[role=alertdialog],dialog[open],[role=listbox],[data-popup-open]',
        )
      )
        return
      e.preventDefault()
      press(stamp)
    }
    const release = () => press(undefined)
    const up = (e: KeyboardEvent) => {
      if (e.key === '\\' || e.code === 'Backslash') release()
    }
    window.addEventListener('keydown', start)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', release)
    return () => {
      window.removeEventListener('keydown', start)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', release)
      release()
    }
  }, [enabled, stamp])
  return { peeking, press: (yes: boolean) => press(yes ? stamp : undefined) }
}

export function useComparison(
  card: SkillCard | undefined,
  request: SkillRequest | undefined,
  plan: Plan | undefined,
  variant: number,
) {
  const { data, pid } = useSession()
  const active = useDesk((s) => s.directing)
  const mutation = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    retry: false,
    gcTime: 0,
    networkMode: 'always',
    mutationFn: async (s: Invocation) => {
      const out = await experience.compare(pid, s.card, s.request)
      if (
        out.format !== s.format ||
        !isEqual(out.current.keys, s.plan.keys) ||
        !isEqual(out.current.captions, s.plan.titles)
      )
        throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'skill_changed')
      return out
    },
  })
  const [choice, select] = useState<ComparisonMode>('preview')
  const doc = data.revision.document
  const format =
    card?.package.recipe.tool === 'camera/1' ? doc.format : doc.board.format
  const target =
    card && request && plan && !plan.error
      ? { card, request, plan, format }
      : undefined
  // A late response only belongs to its exact saved cut, target, version, range, text and controls.
  const visible = !!target && sameVersion(target, mutation.variables)
  const { variables, reset } = mutation
  useEffect(() => {
    if (variables && !visible) reset()
  }, [visible, variables, reset])
  const result = visible ? mutation.data : undefined
  const reference = result && proofReference(result, variant)
  const mode = choice === 'reference' && !reference ? 'preview' : choice
  const { peeking, press } = usePeek(!!result && active, result)
  const alt: ComparisonMode =
    mode === 'preview' ? (reference ? 'reference' : 'source') : 'preview'
  const screen = result && {
    current: result.current.number,
    reference,
    mode: peeking ? alt : mode,
    readOnly: peeking || mode !== 'preview',
    change: (v: ComparisonMode) => {
      press(false)
      select(v)
    },
  }
  function close() {
    press(false)
    select('preview')
    mutation.reset()
  }
  return {
    result,
    screen,
    alt,
    peeking,
    press,
    close,
    pending: visible && mutation.isPending,
    error: visible ? mutation.error : null,
    ready: !!target,
    start: () => {
      if (target) {
        select('preview')
        mutation.mutate(target)
      }
    },
  }
}
export type Comparison = ReturnType<typeof useComparison>

function History({ data, shown }: { data: SkillComparison; shown?: number }) {
  const tx = useText()
  return (
    <table className="xp-metrics">
      <caption>{tx('xpOutcomes')}</caption>
      <thead>
        <tr>
          <th scope="col">{tx('xpVersion')}</th>
          <th scope="col">{tx('xpDone')}</th>
          <th scope="col">{tx('xpModified')}</th>
          <th scope="col">{tx('xpUsed')}</th>
        </tr>
      </thead>
      <tbody>
        {[data.current, data.previous].map((v) => {
          if (!v) return null
          const n = data.outcomes[v.id]
          return (
            <tr key={v.id} aria-current={shown === v.number || undefined}>
              <th scope="row">{tx('lookRevShort', { n: v.number })}</th>
              <td>
                {n?.completed ?? 0} / {n?.approved ?? 0}
              </td>
              <td>{n?.adjusted ?? 0}</td>
              <td>
                {data.current.keys.length ? (n?.on_cut ?? 0) : tx('xpUnknown')}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function CompareTools({
  check,
  busy,
  children,
}: {
  check: Comparison
  busy: boolean
  children?: ReactNode
}) {
  const tx = useText()
  const { result, screen, alt, peeking, press } = check
  const previous = result?.previous
  const show = screen?.reference
  const label =
    alt === 'preview'
      ? tx('xpSeeCurrent')
      : alt === 'reference'
        ? tx('xpSeePrevious')
        : tx('xpSeeSource')
  return (
    <section className="xp-tools" aria-label={tx('xpCompare')}>
      <div className="xp-buttons">
        <Button
          size="sm"
          variant={result ? 'secondary' : 'outline'}
          loading={check.pending}
          disabled={busy || !check.ready || check.pending}
          aria-expanded={!!result}
          onClick={() => (result ? check.close() : check.start())}
        >
          {result ? <X /> : <Columns2 />}
          {tx(result ? 'xpEnd' : 'xpCompare')}
        </Button>
        {children}
      </div>
      <Problem reason={check.error} dismiss={check.close} />
      {result && screen && (
        <div className="xp-results">
          <div className="cs-line">
            <strong>{tx('xpLocal')}</strong>
            <code>
              {result.current.keys.length
                ? tx('xpSpan', { n: result.end - result.start })
                : tx('xpLayouts', { n: result.current.captions.length })}
            </code>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="xp-blink"
            aria-pressed={peeking}
            aria-keyshortcuts={'\\'}
            onPointerDown={(e) => {
              if (e.button === 0) {
                e.currentTarget.setPointerCapture(e.pointerId)
                press(true)
              }
            }}
            onPointerUp={() => press(false)}
            onPointerCancel={() => press(false)}
            onLostPointerCapture={() => press(false)}
            onBlur={() => press(false)}
            onKeyDown={(e) => {
              if (
                [' ', 'Enter'].includes(e.key) &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault()
                press(true)
              }
            }}
            onKeyUp={(e) => {
              if ([' ', 'Enter'].includes(e.key)) press(false)
            }}
          >
            <Columns2 />
            {label}
            <kbd>{'\\'}</kbd>
          </Button>
          {!previous && <small>{tx('xpNoPrior')}</small>}
          {previous && !show && (
            <small>{tx('xpCannotCompare', { n: previous.number })}</small>
          )}
          {screen.readOnly && (
            <output>
              {screen.mode === 'source'
                ? tx('xpBypass')
                : tx('xpReadOnly', {
                    n:
                      screen.mode === 'reference' && show
                        ? show.number
                        : screen.current,
                  })}
            </output>
          )}
          {screen.mode === 'reference' &&
            show &&
            (show.plan.keys.length ? (
              <ZoomGraph keys={show.plan.keys} />
            ) : (
              <p className="xp-sample">{show.plan.caption}</p>
            ))}
          <History
            data={result}
            shown={
              screen.mode === 'preview'
                ? screen.current
                : screen.mode === 'reference'
                  ? show?.number
                  : undefined
            }
          />
          <small>
            {tx(result.current.keys.length ? 'xpAdoption' : 'xpTitleHelp')}
          </small>
        </div>
      )}
    </section>
  )
}
