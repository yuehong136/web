import { SKILL_DIGEST } from '@/api/skill-identifiers'
import {
  Check,
  Film,
  Image as ImageIcon,
  FileSearch,
  SlidersHorizontal,
} from 'lucide-react'
import type { RenderTool, RenderJob, RenderPlan } from '@/api/creative-renders'
import { useText } from './common'

export function toolLabel(t: RenderTool, tx: ReturnType<typeof useText>) {
  if (t.name === 'lan-orrery') return tx('xrOrrery')
  if (t.name === 'lan-registration') return tx('xrRegistration')
  return t.name
}

export function Tools({
  tools,
  item,
  pick,
  disabled,
}: {
  tools: RenderTool[]
  item: RenderTool
  pick: (t: RenderTool) => void
  disabled: boolean
}) {
  const tx = useText()
  return (
    <fieldset className="csr-tools" disabled={disabled}>
      <legend>{tx('xrTool')}</legend>
      <div>
        {tools.map((t) => {
          const clip = t.profile === 'remotion'
          return (
            <button
              key={t.pin.version_id}
              type="button"
              aria-pressed={item === t}
              title={t.space + ' / ' + t.name + ' · ' + t.pin.version}
              onClick={() => pick(t)}
            >
              {clip ? <Film /> : <ImageIcon />}
              <span>
                <bdi>{toolLabel(t, tx)}</bdi>
                <small>
                  {clip
                    ? tx('xrMovie')
                    : tx('xrImage', {
                        width: t.output.width,
                        height: t.output.height,
                      })}
                </small>
              </span>
              {item === t && <Check aria-hidden />}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function Palette({
  value,
  change,
  disabled,
}: {
  value: RenderPlan['input']['palette']
  change: (value: RenderPlan['input']['palette']) => void
  disabled: boolean
}) {
  const tx = useText()
  return (
    <fieldset className="csr-colors" disabled={disabled}>
      <legend>{tx('xrColor')}</legend>
      <div>
        {(['brass', 'jade'] as const).map((c) => (
          <button
            key={c}
            type="button"
            data-color={c}
            aria-pressed={c === value}
            onClick={() => change(c)}
          >
            <span aria-hidden />
            {tx(c === 'brass' ? 'xrBrass' : 'xrJade')}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <code>{value}</code>
      </dd>
    </>
  )
}

export function Details({
  tool,
  environment,
  plan,
  job,
}: {
  tool: RenderTool
  environment: RenderPlan['environment']
  plan?: RenderPlan
  job?: RenderJob
}) {
  const tx = useText()
  const data = job ?? plan
  if (!data) return null
  return (
    <details className="csr-details">
      <summary>
        {job ? <FileSearch /> : <SlidersHorizontal />}
        {tx(job ? 'xrInspector' : 'xrProof')}
      </summary>
      <dl>
        <dt>{tx('xrPackage')}</dt>
        <dd>
          <bdi>
            {tool.space} / {tool.name} · {tool.pin.version}
          </bdi>
          <code>{tool.pin.digest}</code>
        </dd>
        <Pair label={tx('xrBasis')} value={data.case.input_digest} />
        {plan && (
          <dd>
            <pre dir="ltr">{JSON.stringify(plan.input, null, 2)}</pre>
          </dd>
        )}
        <Pair label={tx('xrContainer')} value={environment.image} />
        <dt>{tx('xrToolchain')}</dt>
        <dd>
          <code>
            {Object.entries(environment.tools)
              .map(([k, v]) => k + ' ' + v)
              .join('\n')}
          </code>
        </dd>
        {job && (
          <>
            <dt>{tx('xrInspector')}</dt>
            <dd>
              <code>
                {job.events
                  .map(
                    (e) => new Date(e.at).toLocaleTimeString() + ' ' + e.type,
                  )
                  .join('\n')}
              </code>
            </dd>
            {job.artifact && (
              <>
                <dt>{SKILL_DIGEST}</dt>
                <dd>
                  <code>{job.artifact.sha256}</code>
                </dd>
              </>
            )}
          </>
        )}
      </dl>
    </details>
  )
}
