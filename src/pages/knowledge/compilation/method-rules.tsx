import { useId, useState } from 'react'
import {
  BookOpen,
  Check,
  FileText,
  Lightbulb,
  Plus,
  Trash2,
} from 'lucide-react'
import type {
  CompiledDesk,
  MethodEntry,
  MethodOrigin,
} from '@/api/compiled-methods'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  blankRule,
  navigateTo,
  useAuthorText,
  type Form,
  type Rule,
} from './method-model'
import { MethodPassages, Passage } from './method-passages'

interface Props {
  origin: MethodOrigin
  source: CompiledDesk['source']
  item: MethodEntry | null
  form: Form
  change: (v: Form) => void
  refresh: () => void
}

export function MethodRules({
  source,
  item,
  form,
  change,
  origin,
  refresh,
}: Props) {
  const tx = useAuthorText()
  const [target, setTarget] = useState(0)
  const id = useId()
  const panel = id + '-passages'
  const rules = form.checks
  const selected = Math.min(target, rules.length - 1)
  const patch = (i: number, fields: Partial<Rule>) =>
    change({
      ...form,
      checks: rules.map((r, j) => (i === j ? { ...r, ...fields } : r)),
    })
  const field = (
    name: 'title' | 'trigger' | 'exclude' | 'inputs' | 'deliverable',
  ) => (
    <Input
      label={tx(name === 'title' ? 'name' : name)}
      placeholder={tx(name === 'title' ? 'nameHint' : `${name}Hint`)}
      value={form[name]}
      maxLength={name === 'inputs' || name === 'deliverable' ? 480 : 96}
      onChange={(e) => change({ ...form, [name]: e.target.value })}
    />
  )
  function add() {
    setTarget(rules.length)
    change({ ...form, checks: [...rules, blankRule()] })
    requestAnimationFrame(() => navigateTo(id + rules.length))
  }
  function remove(i: number) {
    change({ ...form, checks: rules.filter((_, j) => i !== j) })
    setTarget(Math.max(0, selected - (i <= selected ? 1 : 0)))
    requestAnimationFrame(() => navigateTo(id + Math.min(i, rules.length - 2)))
  }
  return (
    <div className="km-layout">
      <section className="km-pane km-stack" aria-label={tx('plan')}>
        {field('title')}
        <div className="km-fields">
          {field('trigger')}
          {field('exclude')}
        </div>
        <div className="km-fields">
          {field('inputs')}
          {field('deliverable')}
        </div>
        <div className="km-heading">
          <h3>
            <BookOpen />
            {tx('rules')}
          </h3>
          <small>{rules.length} / 6</small>
        </div>
        {rules.map((r, i) => {
          const numeric = r.kind === 'max_lines' || r.kind === 'max_chars'
          const changed = !r.citation && item?.changed.includes(i)
          return (
            <div
              key={i}
              className="km-rule km-stack"
              data-active={selected === i}
            >
              <div className="km-heading">
                <Label htmlFor={id + i}>{tx('rule', { n: i + 1 })}</Label>
                {rules.length > 1 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={tx('remove', { n: i + 1 })}
                    onClick={() => remove(i)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
              <Textarea
                id={id + i}
                rows={2}
                placeholder={tx('ruleHint')}
                value={r.instruction}
                maxLength={480}
                onFocus={() => setTarget(i)}
                onChange={(e) => patch(i, { instruction: e.target.value })}
              />
              <div className="km-fields km-check">
                <div className="km-field">
                  <Label htmlFor={id + '-basis' + i}>{tx('basis')}</Label>
                  <Select
                    value={r.basis}
                    onValueChange={(v) =>
                      patch(i, {
                        basis: v === 'direct' ? 'direct' : 'interpretation',
                      })
                    }
                  >
                    <SelectTrigger id={id + '-basis' + i}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="direct">{tx('direct')}</SelectItem>
                      <SelectItem value="interpretation">
                        {tx('interpretation')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="km-field">
                  <Label htmlFor={id + '-kind' + i}>{tx('kind')}</Label>
                  <Select
                    value={r.kind}
                    onValueChange={(v) => {
                      const kind = v as Rule['kind']
                      patch(i, {
                        kind,
                        value:
                          kind.startsWith('max_') === numeric &&
                          r.kind !== 'private_exclude'
                            ? r.value
                            : '',
                      })
                    }}
                  >
                    <SelectTrigger id={id + '-kind' + i}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(
                        [
                          'max_chars',
                          'max_lines',
                          'include',
                          'private_exclude',
                          'exclude',
                        ] as const
                      ).map((k) => (
                        <SelectItem key={k} value={k}>
                          {tx(k === 'exclude' ? 'excludeText' : k)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  label={tx('value')}
                  value={r.value}
                  inputMode={numeric ? 'numeric' : 'text'}
                  maxLength={numeric ? 3 : 96}
                  aria-invalid={
                    !!(
                      numeric &&
                      r.value &&
                      (!/^\d+$/.test(r.value) || +r.value > 480 || +r.value < 1)
                    )
                  }
                  placeholder={tx(numeric ? 'numeric' : 'phrase')}
                  onChange={(e) => patch(i, { value: e.target.value })}
                />
              </div>
              {r.kind === 'private_exclude' && (
                <p className="km-note">{tx('keepLocal')}</p>
              )}
              {r.basis === 'interpretation' && (
                <small className="km-warn">
                  <Lightbulb />
                  {tx('interpretation')}
                </small>
              )}
              {changed && <p className="km-warn">{tx('changed')}</p>}
              {r.citation && <Passage citation={r.citation} source={source} />}
              <div>
                <Button
                  type="button"
                  variant={r.citation ? 'ghost' : 'outline'}
                  size="sm"
                  aria-controls={panel}
                  aria-label={
                    tx(r.citation ? 'recite' : 'cite') +
                    ' · ' +
                    tx('rule', { n: i + 1 })
                  }
                  onClick={() => {
                    setTarget(i)
                    requestAnimationFrame(() => navigateTo(panel))
                  }}
                >
                  {r.citation ? <Check /> : <FileText />}
                  {tx(r.citation ? 'recite' : 'cite')}
                </Button>
              </div>
            </div>
          )
        })}
        {rules.length < 6 && (
          <Button type="button" variant="ghost" onClick={add}>
            <Plus />
            {tx('add')}
          </Button>
        )}
      </section>
      <aside className="km-pane">
        <MethodPassages
          key={selected}
          target={selected}
          panel={panel}
          source={source}
          origin={origin}
          current={rules[selected].citation}
          onRefresh={refresh}
          onCite={(c) => {
            const prev = rules[selected].citation?.source
            if (
              prev?.chunk !== c.source.chunk ||
              prev.document !== c.source.document ||
              prev.digest !== c.source.digest
            )
              patch(selected, { citation: c })
            requestAnimationFrame(() => navigateTo(id + selected))
          }}
        />
      </aside>
    </div>
  )
}
