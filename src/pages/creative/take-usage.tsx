import { ReceiptText } from 'lucide-react'
import { shooting, type Shoot, type ShootItem } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover'
import { useText } from './common'
import { letter, money } from './direction'
import { Cost, RateSource } from './take-approval'

// A dispatch is not evidence of a charge. Never fill missing usage with
// the preflight offer, and do not add together dollars and yuan.
function subtotal(items: ShootItem[]) {
  let unknown = 0
  const sums = new Map<NonNullable<ShootItem['currency']>, number>()
  for (const { cost_micros, currency } of items) {
    if (!currency || cost_micros == null) unknown++
    else sums.set(currency, (sums.get(currency) ?? 0) + cost_micros)
  }
  const amounts = Array.from(sums, ([code, n]) => money(code, n)).filter(
    (s) => s !== null,
  )
  return { unknown, amounts }
}

export function Usage({ r, expanded }: { r: Shoot; expanded: boolean }) {
  const tx = useText()
  const { cost } = r.scope
  const used = r.items.filter((i) => i.submitted)
  const { amounts, unknown } = subtotal(used)
  const tokens = used.reduce((n, i) => n + (i.tokens ?? 0), 0)
  return (
    <>
      <div className="cs-usage">
        <span>
          {cost.calls ? tx('takeSent', { n: used.length }) : tx('takeLocal')}
        </span>
        {tokens > 0 && <span>{tx('takeUsed', { n: tokens })}</span>}
        {!!unknown && <span>{tx('takeUnpriced', { n: unknown })}</span>}
        {amounts.length ? (
          <span>
            {tx(
              unknown || (shooting(r) && used.length < cost.calls)
                ? 'takeKnownCost'
                : 'takeEstimated',
              {
                amount: amounts.join(' · '),
              },
            )}
          </span>
        ) : shooting(r) && !!cost.calls && !used.length ? (
          <span>
            <Cost cost={cost} />
          </span>
        ) : null}
      </div>
      {expanded &&
        cost.calls > 1 &&
        r.items.map((item, i) => {
          const amount = money(item.currency ?? null, item.cost_micros)
          return (
            <div key={i} className="cs-usage">
              <strong>{letter(i)}</strong>
              <span>{tx(item.state)}</span>
              {item.source && (
                <span>
                  <RateSource value={item.source} />
                </span>
              )}
              {item.submitted && (
                <span>
                  {amount ? tx('takeEstimated', { amount }) : tx('costNotSet')}
                </span>
              )}
            </div>
          )
        })}
    </>
  )
}

export function RecentUsage({ items }: { items: Shoot[] }) {
  const tx = useText()
  const groups = new Map<
    string,
    { name: string; instance: string | null; used: ShootItem[] }
  >()
  for (const { scope, items: results } of items) {
    const used = results.filter((i) => i.submitted)
    if (!scope.cost.calls || !used.length) continue
    const key = JSON.stringify([
      scope.direction.model_id,
      scope.model,
      scope.instance,
    ])
    const row = groups.get(key) ?? {
      name: scope.model ?? tx('model'),
      instance: scope.instance,
      used: [],
    }
    row.used.push(...used)
    groups.set(key, row)
  }
  if (!groups.size) return null
  const rows = Array.from(groups)
  const used = rows.flatMap(([, r]) => r.used)
  const { amounts, unknown } = subtotal(used)
  const title = tx('takeCostDetail')
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          aria-label={title}
          className="cs-recent-cost h-auto min-h-[var(--control-height-sm)] min-w-0 shrink gap-space-xs px-space-xs text-xs whitespace-normal"
        >
          <ReceiptText />
          <span>
            {amounts.length === 1 && !unknown
              ? tx('takeEstimated', { amount: amounts[0] })
              : tx('takeCosts')}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={title}
        className="cs-recent-detail"
      >
        <strong>{title}</strong>
        <small>
          {tx('takeCostCount', { n: items.length, m: used.length })}
        </small>
        <div className="cs-estimates">
          {amounts.map((amount) => (
            <strong key={amount}>{amount}</strong>
          ))}
          {!!unknown && <span>{tx('takeUnpriced', { n: unknown })}</span>}
        </div>
        <ul>
          {rows.map(([key, row]) => {
            const totals = subtotal(row.used)
            return (
              <li key={key}>
                <strong>{row.name}</strong>
                {row.instance && <small>{row.instance}</small>}
                <div className="cs-usage">
                  <span>{tx('takeSent', { n: row.used.length })}</span>
                  {!!totals.unknown && (
                    <span>{tx('takeUnpriced', { n: totals.unknown })}</span>
                  )}
                  {!!totals.amounts.length && (
                    <span>{totals.amounts.join(' · ')}</span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <small>{tx('takeCostNote')}</small>
      </PopoverContent>
    </Popover>
  )
}
