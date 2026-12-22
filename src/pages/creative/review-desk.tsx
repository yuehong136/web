import { useId } from 'react'
import { ArrowLeft, ArrowRight, ScanEye, CheckCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import type { Mission } from '@/api/creative-missions'
import { useSession } from './session'
import { useText, Problem } from './common'
import { ModelPicker } from './director-brief'
import { Miniature, useRowName } from './director-strip'
import { TakeInspection } from './take-inspection'
import type { Director } from './use-director'
import type { Examination } from './director-view'
import {
  inspectedRows,
  localRows,
  reviewBrief,
  repairable,
} from './review-samples'
import { ReviewSheet } from './review-sheet'

export function InspectBatch({ d }: { d: Director }) {
  const { caps } = useSession()
  const tx = useText()
  if (!caps.sequence || !d.detail) return null
  const completed = d.detail.shoots.flatMap((s) =>
    s.items.filter((i) => i.state === 'complete'),
  )
  if (!completed.length) return null
  const results = completed.flatMap((i) =>
    i.inspection?.status === 'checked' ? [i.inspection] : [],
  )
  const options = inspectedRows(d.detail, d.rows)
  const available = !d.stale && options.length > 0
  function enter() {
    const first = options.find((t) => t.row.id === d.focused?.id) ?? options[0]
    const exam = d.state.exam ?? {
      targets: [first.row.id],
      goal: tx('vqPrompt'),
      model: undefined,
      looks: false,
    }
    d.dismiss()
    d.patch({
      screen: true,
      exam,
      grid: false,
      large: false,
      focus: exam.targets[0] ?? first.row.id,
    })
  }
  return (
    <div className="vq-link">
      <div>
        <strong>{tx('vqStatus')}</strong>
        <small>
          {tx('vqScope', {
            checked: results.length,
            total: completed.length,
            flags: results.reduce((n, r) => n + r.flags.length, 0),
          })}
        </small>
      </div>
      {available && (
        <Button
          size="sm"
          variant="outline"
          onClick={enter}
          disabled={d.write.isPending}
        >
          <ScanEye />
          {tx('vqAI')}
        </Button>
      )}
      {!d.stale && !available && d.mission?.state === 'complete' && (
        <small>{tx('vqSelectHint')}</small>
      )}
    </div>
  )
}

export function ReviewDesk({
  d,
  m,
  exam,
}: {
  d: Director
  m: Mission
  exam: Examination
}) {
  const tx = useText()
  const name = useRowName()
  const id = useId()
  const data = inspectedRows(d.detail, d.rows)
  const options = d.planners.filter((p) => p.vision && p.review)
  const model = exam.model === undefined ? (options[0]?.id ?? null) : exam.model
  const selected = data.filter((x) => exam.targets.includes(x.row.id))
  const request = reviewBrief(m, { ...exam, model }, data)
  const max = Math.min(data.length, 3)
  const blocked = d.write.isPending || d.stale
  const repairs = exam.reframe ?? []
  const mayRepair =
    options.some((p) => p.id === model && p.repair) && !m.scope.inspect_id
  const valid =
    !!request &&
    options.some((p) => p.id === model) &&
    !blocked &&
    (!repairs.length || mayRepair)
  function edit(change: Partial<Examination>, focus?: string) {
    if (blocked) return
    const next = { ...exam, ...change }
    if (change.model !== undefined) next.reframe = []
    if (change.targets)
      next.reframe = repairs.filter((id) => next.targets.includes(id))
    d.patch({ exam: next, ...(focus ? { focus } : {}) })
  }
  function toggle(key: string) {
    const targets = exam.targets.includes(key)
      ? exam.targets.filter((t) => t !== key)
      : [...exam.targets, key]
    if (targets.length <= 3)
      edit({ targets }, targets.includes(key) ? key : targets.at(-1))
  }
  return (
    <div className="da-desk">
      <ReviewSheet
        d={d}
        items={localRows(selected, m.revision_id)}
        heading={tx('vqBoth')}
        extra={<small>{tx('vqLocal')}</small>}
      />
      <aside className="da-panel" aria-busy={d.write.isPending}>
        <Problem
          reason={d.write.error ?? d.catalog.error}
          dismiss={d.dismiss}
        />
        <div className="da-scroll">
          <div className="da-stack">
            <section className="da-section">
              <h2>{tx('vqInspect')}</h2>
              <p>{tx('vqHints')}</p>
              <div className="da-kv">
                <strong>{tx('vqChoose')}</strong>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={blocked || !max}
                  onClick={() => {
                    const targets =
                      selected.length === max
                        ? []
                        : data.slice(0, max).map((x) => x.row.id)
                    edit({ targets }, targets[0])
                  }}
                >
                  <CheckCheck />
                  {tx(
                    selected.length === max
                      ? 'daNone'
                      : data.length <= 3
                        ? 'vqSelectAll'
                        : 'vqAll',
                  )}
                </Button>
              </div>
              {mayRepair && <small>{tx('rfPermitNote')}</small>}
              <div className="vq-list">
                {data.map((item) => {
                  const { row, take } = item
                  const active = selected.some((x) => x.row.id === row.id)
                  const box = id + row.id
                  return (
                    <div
                      key={row.id}
                      className="vq-option"
                      data-selected={active}
                    >
                      <Label htmlFor={box} className="da-line">
                        <Checkbox
                          id={box}
                          checked={active}
                          aria-label={tx('vqPick', { name: name(row) })}
                          disabled={
                            blocked || (!active && selected.length >= 3)
                          }
                          onCheckedChange={() => toggle(row.id)}
                        />
                        <Miniature row={row} />
                        <span>
                          <b>{name(row)}</b>
                          <small>{row.name}</small>
                        </span>
                      </Label>
                      <TakeInspection r={take} index={0} name={name(row)} />
                      {mayRepair &&
                        active &&
                        (repairable(m, item) ? (
                          <Label className="da-check" htmlFor={box + '-repair'}>
                            <Checkbox
                              id={box + '-repair'}
                              disabled={blocked}
                              checked={repairs.includes(row.id)}
                              aria-label={tx('rfGrant', { name: name(row) })}
                              onCheckedChange={(on) =>
                                edit(
                                  {
                                    reframe:
                                      on === true
                                        ? [...repairs, row.id]
                                        : repairs.filter((x) => x !== row.id),
                                  },
                                  row.id,
                                )
                              }
                            />
                            <span>{tx('rfPermit')}</span>
                          </Label>
                        ) : (
                          <small>{tx('rfProtected')}</small>
                        ))}
                    </div>
                  )
                })}
              </div>
              {data.length < m.steps.length && (
                <small>{tx('vqSelectHint')}</small>
              )}
            </section>
            <section className="da-section">
              {options.length > 0 ? (
                <ModelPicker
                  value={model}
                  options={options}
                  label={tx('vqModel')}
                  change={(model) => edit({ model })}
                  empty={tx('vqNoModel')}
                />
              ) : (
                !d.catalog.isPending && (
                  <p className="da-warning">{tx('vqMissingModel')}</p>
                )
              )}
              <Label htmlFor={id + 'goal'}>{tx('vqQuestion')}</Label>
              <Textarea
                id={id + 'goal'}
                rows={4}
                value={exam.goal}
                maxLength={1200}
                disabled={blocked}
                onChange={(e) => edit({ goal: e.target.value })}
              />
              <Label htmlFor={id + 'looks'} className="da-check">
                <Checkbox
                  id={id + 'looks'}
                  checked={exam.looks}
                  disabled={blocked}
                  onCheckedChange={(v) => edit({ looks: v === true })}
                />
                <span>{tx('vqLookHelp')}</span>
              </Label>
            </section>
          </div>
        </div>
        <footer className="da-footer">
          <strong aria-live="polite">
            {tx('vqSelected', { n: selected.length })}
          </strong>
          <small>
            {repairs.length
              ? tx('rfCount', { n: repairs.length })
              : tx('vqPrivate')}
          </small>
          <div className="da-buttons">
            <Button
              variant="outline"
              disabled={d.write.isPending}
              onClick={() => {
                d.dismiss()
                d.patch({ screen: false })
              }}
            >
              <ArrowLeft />
              {tx('vqBack')}
            </Button>
            <Button
              disabled={!valid}
              loading={d.write.isPending}
              onClick={() => valid && d.ask(request)}
            >
              {tx('vqReady')}
              <ArrowRight />
            </Button>
          </div>
        </footer>
      </aside>
    </div>
  )
}
