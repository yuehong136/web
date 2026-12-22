import { versionTag } from '@/components/skill-use/format'
import { Check, FileCheck2, FlaskConical, Minus, X } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { MethodEntry, CompiledDesk } from '@/api/compiled-methods'
import { type Form, useAuthorText } from './method-model'
import { Passage } from './method-passages'

function Score({ pass }: { pass?: boolean }) {
  const tx = useAuthorText()
  return (
    <span
      className="km-score"
      data-state={pass === undefined ? 'idle' : pass ? 'pass' : 'fail'}
    >
      {pass === undefined ? <Minus /> : pass ? <Check /> : <X />}
      {pass !== undefined && tx(pass ? 'pass' : 'fail')}
    </span>
  )
}
type Props = {
  form: Form
  change: (f: Form) => void
  item: MethodEntry | null
  source: CompiledDesk['source']
}
export function MethodExamples({ form, change, item, source }: Props) {
  const tx = useAuthorText()
  return (
    <div className="km-layout">
      <section className="km-pane km-stack">
        <div className="km-heading">
          <h3>
            <FlaskConical />
            {tx('test')}
          </h3>
        </div>
        <p className="km-note">{tx('local')}</p>
        {(['eligible', 'example', 'unrelated'] as const).map((name) => (
          <Label key={name}>
            {tx(name)}
            <Textarea
              value={form[name]}
              rows={3}
              maxLength={480}
              placeholder={tx(`${name}Hint`)}
              onChange={(e) => change({ ...form, [name]: e.target.value })}
            />
          </Label>
        ))}
      </section>
      <aside className="km-pane km-stack">
        <h3>
          <FileCheck2 />
          {tx('summary')}
        </h3>
        <div className="km-heading">
          <span>
            {tx('trigger')} · <bdi>{form.trigger}</bdi>
          </span>
          <Score pass={item?.examples.positive} />
        </div>
        <div className="km-heading">
          <span>
            {tx('exclude')} · <bdi>{form.exclude}</bdi>
          </span>
          <Score pass={item?.examples.negative} />
        </div>
        {form.checks.map((r, i) => (
          <div key={i} className="km-stack km-excerpt">
            <div className="km-heading">
              <span>{tx('rule', { n: i + 1 })}</span>
              <Score pass={item?.examples.checks[i]} />
            </div>
            <p dir="auto">{r.instruction}</p>
            <small>
              {tx(r.kind === 'exclude' ? 'excludeText' : r.kind)} ·{' '}
              <bdi>{r.value}</bdi>
            </small>
            {r.citation && (
              <details>
                <summary>{tx('source')}</summary>
                <Passage citation={r.citation} source={source} />
              </details>
            )}
          </div>
        ))}
      </aside>
    </div>
  )
}

export function MethodReview({
  item,
  active,
  source,
}: {
  item: MethodEntry
  active: MethodEntry | null
  source: CompiledDesk['source']
}) {
  const tx = useAuthorText()
  const { draft: d, examples: e } = item
  return (
    <div className="km-layout">
      <section className="km-pane km-stack">
        <div className="km-heading">
          <h3 dir="auto">
            <FileCheck2 />
            {d.title}
          </h3>
          <code title={item.proof}>#{item.proof.slice(0, 10)}</code>
        </div>
        <dl className="km-lines">
          {(['trigger', 'exclude', 'inputs', 'deliverable'] as const).map(
            (k) => (
              <div key={k}>
                <dt>{tx(k)}</dt>
                <dd dir="auto">{d[k]}</dd>
              </div>
            ),
          )}
        </dl>
        {d.checks.map((r, i) => (
          <div key={i} className="km-stack km-rule">
            <div className="km-heading">
              <strong>
                {tx('rule', { n: i + 1 })} · {tx(r.basis)}
              </strong>
              <Score pass={e.checks[i]} />
            </div>
            <p dir="auto">{r.instruction}</p>
            <small>
              {tx(r.kind === 'exclude' ? 'excludeText' : r.kind)} ·{' '}
              <bdi>{r.value}</bdi>
            </small>
            {item.changed.includes(i) && (
              <p className="km-warn">{tx('changed')}</p>
            )}
            <Passage citation={item.citations[i]} source={source} />
          </div>
        ))}
      </section>
      <aside className="km-pane km-stack">
        <h3>
          <FlaskConical />
          {tx('summary')}
        </h3>
        {(['eligible', 'example', 'unrelated'] as const).map((k) => (
          <div key={k} className="km-excerpt">
            <div className="km-heading">
              <span>{tx(k)}</span>
              <Score
                pass={
                  k === 'eligible'
                    ? e.positive
                    : k === 'unrelated'
                      ? e.negative
                      : e.checks.every(Boolean)
                }
              />
            </div>
            <p dir="auto">{d[k]}</p>
          </div>
        ))}
        {item.pin && <p className="km-note">{tx('useHint')}</p>}
        <p>{tx('only')}</p>
        <details>
          <summary>{tx('instructions')}</summary>
          <pre>{item.instructions}</pre>
        </details>
        {active && active.proof !== item.proof && (
          <details>
            <summary>
              {tx('previous')}
              {active.version !== null &&
                ' · ' + versionTag(String(active.version))}
            </summary>
            <pre>{active.instructions}</pre>
          </details>
        )}
      </aside>
    </div>
  )
}
