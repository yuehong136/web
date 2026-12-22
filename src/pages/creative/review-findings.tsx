import { Aperture, ArrowLeft, ArrowRight, Images } from 'lucide-react'
import type { Finding } from '@/api/creative-evidence'
import type { Mission } from '@/api/creative-missions'
import { Button } from '@/components/ui/button'
import { useText, Problem, type Label } from './common'
import type { pairedFinding } from './review-samples'
import type { Director } from './use-director'

const values: Record<Finding['verdict'], Label> = {
  unknown: 'vqUnknown',
  watch: 'vqWatch',
  clear: 'vqClear',
  defect: 'vqDefect',
}
const labels = {
  subject: 'vqSubject',
  framing: 'vqFraming',
  continuity: 'vqContinuity',
} as const
export function findingLabel(f: Finding) {
  return values[f.verdict]
}

export function ReviewNotes({
  d,
  f,
  repair,
}: {
  d: Director
  f: ReturnType<typeof pairedFinding>
  repair: boolean
}) {
  const tx = useText()
  return (
    <div className="vq-findings">
      <div className="vq-grades">
        {(['subject', 'framing', 'continuity'] as const).map((key) => (
          <span key={key} data-value={f[key]}>
            <small>{tx(labels[key])}</small>
            <b>{tx(values[f[key]])}</b>
          </span>
        ))}
      </div>
      {(!f.peer || !f.source) && (
        <small>
          {tx(f.source ? 'vqNeedPeer' : f.peer ? 'vqNeedSource' : 'vqNeedBoth')}
        </small>
      )}
      <p>{f.observation}</p>
      <div className="vq-markers">
        <small>{tx('vqSupport')}</small>
        {f.evidence.map((n) => (
          <Button
            key={n}
            variant="outline"
            size="sm"
            aria-label={tx('vqShowImage', { n })}
            onClick={() => {
              d.locate(f.target_id)
              d.patch({ cited: n, remix: false, large: false, grid: false })
            }}
          >
            {tx('vqIndex', { n })}
          </Button>
        ))}
      </div>
      <p>{f.recommendation}</p>
      {repair && <small>{tx('vqReframeHint')}</small>}
    </div>
  )
}
export function ReviewActions({
  d,
  m,
  problem,
}: {
  d: Director
  m: Mission
  problem: Label | undefined
}) {
  const tx = useText()
  const enabled = m.proposal!.beats.some((b) => b.source)
  const busy = d.write.isPending
  const repair =
    d.steps.find((step) => step.target_id === d.focused?.id) ?? d.steps[0]
  return (
    <footer className="da-footer">
      {d.state.remix ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => d.patch({ remix: false, grid: false })}
        >
          <Images />
          {tx('vqRestore')}
        </Button>
      ) : (
        enabled &&
        !m.trial_id &&
        repair && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              d.patch({
                remix: true,
                focus: repair.target_id,
                compare: 'after',
                grid: false,
              })
            }
          >
            <Aperture />
            {tx('vqFrom')}
          </Button>
        )
      )}
      {m.error && <Problem reason={m.error} />}
      <small>
        {tx(
          m.trial_id
            ? 'rfPending'
            : m.scope.reframe && !m.error
              ? 'rfHeld'
              : !enabled
                ? 'vqNoCorrection'
                : (problem ?? 'vqOmits'),
        )}
      </small>
      <div className="da-buttons">
        <Button
          variant="outline"
          onClick={() => d.show(m.scope.inspect_id!)}
          disabled={busy}
        >
          <ArrowLeft />
          {tx('vqPast')}
        </Button>
        {m.trial_id ? (
          <Button disabled={busy} onClick={() => d.show(m.trial_id!)}>
            {tx('rfOpen')}
            <ArrowRight />
          </Button>
        ) : (
          enabled &&
          !d.stale && (
            <Button
              loading={busy}
              disabled={busy || !!problem}
              onClick={d.preview}
            >
              {tx('vqReshoot', { n: d.steps.length })}
              <ArrowRight />
            </Button>
          )
        )}
      </div>
    </footer>
  )
}
