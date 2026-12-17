import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChartColumn, CircleAlert } from 'lucide-react'
import { APIError } from '@/api/client'
import type { ImageUsageFilter, ImageUsageSummary } from '@/api/image-usage'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useImageUsage } from '@/hooks/use-image-usage-request'
import { formatCost, formatCount } from '@/pages/settings/model-gateway/utils'

const prefix = 'settings.models.imageUsage'
const periods = { today: 1, week: 7, month: 30 } as const

function UsageReport({ data }: { data: ImageUsageSummary }) {
  const { t } = useTranslation()
  const { totals } = data
  const cost = (value: number | null) =>
    value === null ? t(`${prefix}.unknown`) : formatCost(value)
  if (totals.requests === 0)
    return (
      <output className="block py-space-xl text-center text-sm text-fg-muted">
        {t(`${prefix}.empty`)}
      </output>
    )
  const metrics = [
    ['requests', formatCount(totals.requests)],
    ['successful', formatCount(totals.successful)],
    ['generated', formatCount(totals.generated_images)],
    ['cost', cost(totals.cost_usd)],
  ]
  return (
    <>
      <dl className="grid grid-cols-2 gap-space-md rounded-radius-lg bg-fill-muted p-space-md sm:grid-cols-4">
        {metrics.map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs text-fg-muted">{t(`${prefix}.${key}`)}</dt>
            <dd className="mt-space-2xs text-lg font-semibold [overflow-wrap:anywhere] tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="text-xs text-fg-muted">
        {totals.unknown_costs > 0 && (
          <p className="mb-space-xs flex items-center gap-space-xs text-fg">
            <CircleAlert aria-hidden className="size-icon-sm shrink-0" />
            {t(`${prefix}.missing`, { count: totals.unknown_costs })}
          </p>
        )}
        {t(`${prefix}.estimate`)}
      </div>
      <section>
        <h3 className="text-sm font-semibold">{t(`${prefix}.breakdown`)}</h3>
        {data.groups > data.items.length && (
          <p className="text-xs text-fg-muted">
            {t(`${prefix}.top`, { count: data.groups })}
          </p>
        )}
        <ul className="divide-y divide-line-subtle">
          {data.items.map((row) => (
            <li
              key={JSON.stringify([
                row.provider,
                row.model_name,
                row.agent_id,
                row.source,
                row.operation,
              ])}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-space-sm py-space-sm text-sm"
            >
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-medium">{row.model_name}</p>
                <p className="text-xs text-fg-muted">
                  {[
                    row.provider,
                    t(`${prefix}.source.${row.source}`),
                    row.agent_name || row.agent_id,
                    t(`${prefix}.operation.${row.operation}`),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="text-end tabular-nums">
                <p className="font-medium">{cost(row.cost_usd)}</p>
                <p className="text-xs text-fg-muted">
                  {t(`${prefix}.requestCount`, { count: row.requests })} ·{' '}
                  {t(`${prefix}.imageCount`, { count: row.generated_images })}
                </p>
                {row.unknown_costs > 0 && row.cost_usd !== null && (
                  <p className="text-xs text-fg-muted">
                    {t(`${prefix}.excluded`, { count: row.unknown_costs })}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function UsageBrowser() {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<keyof typeof periods>('week')
  const [scope, setScope] = useState<ImageUsageFilter['scope']>('mine')
  const query = useImageUsage({ days: periods[period], scope })
  const denied = query.error instanceof APIError && query.error.status === 403
  return (
    <DialogBody className="flex min-w-0 flex-col gap-space-md">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <SegmentedControl
          size="sm"
          className="max-w-full overflow-x-auto"
          aria-label={t(`${prefix}.period`)}
          value={period}
          onValueChange={setPeriod}
          options={(['today', 'week', 'month'] as const).map((value) => ({
            value,
            label: t(`${prefix}.${value}`),
          }))}
        />
        {(scope === 'tenant' || query.data?.can_view_tenant) && (
          <SegmentedControl
            size="sm"
            className="max-w-full overflow-x-auto"
            aria-label={t(`${prefix}.scope`)}
            value={scope}
            onValueChange={setScope}
            options={(['mine', 'tenant'] as const).map((value) => ({
              value,
              label: t(`${prefix}.${value}`),
            }))}
          />
        )}
      </div>
      {query.isPending ? (
        <output>{t('common.loading')}</output>
      ) : query.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-space-sm text-sm"
        >
          {denied ? t('common.errors.forbidden') : t(`${prefix}.failed`)}
          {!denied && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
            >
              {t('common.retry')}
            </Button>
          )}
        </div>
      ) : (
        <UsageReport data={query.data} />
      )}
    </DialogBody>
  )
}

export function ImageUsageDialog() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={t(`${prefix}.title`)}
      >
        <ChartColumn aria-hidden className="size-icon-sm" />
        <span className="hidden sm:inline">{t(`${prefix}.title`)}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          modal
          size="lg"
          returnFocusRef={trigger}
          className="max-h-[85dvh]"
        >
          <DialogHeader>
            <DialogTitle>{t(`${prefix}.title`)}</DialogTitle>
            <DialogDescription>{t(`${prefix}.hint`)}</DialogDescription>
          </DialogHeader>
          {open && <UsageBrowser />}
        </DialogContent>
      </Dialog>
    </>
  )
}
