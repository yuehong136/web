import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, RefreshCw, X } from 'lucide-react'
import type { ImageBatch } from '@/api/image-generations'
import type { ImageUsageMetrics } from '@/api/image-usage-metrics'
import { Button } from '@/components/ui/button'
import {
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { useImageBatchUsage } from '@/hooks/use-image-generation-request'
import { formatImageCost, unpricedRequests } from '@/lib/image-cost'

const key = 'studio.images.usage'

function PriceEstimate({
  estimate,
}: {
  estimate: NonNullable<ImageUsageMetrics['estimate']>
}) {
  const { t, i18n } = useTranslation()
  const cny = (amount: number) => formatImageCost(i18n.language, amount, 'CNY')
  return (
    <div className="space-y-space-xs rounded-radius-lg bg-fill-muted p-space-md text-xs text-fg-muted tabular-nums">
      <p className="flex flex-wrap items-baseline justify-between gap-space-xs text-sm text-fg">
        {t(`${key}.reference`, { count: estimate.requests })}
        <strong className="text-lg font-semibold">
          {cny(estimate.cost_cny)}
        </strong>
      </p>
      <p>
        {t(`${key}.breakdown`, {
          input: cny(estimate.input_cny),
          output: cny(estimate.output_cny),
        })}
      </p>
      {estimate.cost_usd !== null && (
        <p>
          {t(`${key}.dollarReference`, {
            amount: formatImageCost(i18n.language, estimate.cost_usd, 'USD'),
          })}
        </p>
      )}
    </div>
  )
}

type UsageQuery = {
  data?: ImageUsageMetrics
  isError: boolean
  isFetching: boolean
  refetch: () => unknown
}
export function ImageUsageReport({
  query,
  hint,
}: {
  query: UsageQuery
  hint?: string
}) {
  const { t, i18n } = useTranslation()
  const { data, isFetching, isError, refetch } = query
  const missing = data ? unpricedRequests(data) : 0
  return (
    <>
      {isError ? (
        <p role="alert" className="text-sm text-warning-fg">
          {t(`${key}.failed`)}
        </p>
      ) : !data ? (
        <output className="text-sm">{t('common.loading')}</output>
      ) : data.requests === 0 ? (
        <output className="text-sm text-warning-fg">{t(`${key}.empty`)}</output>
      ) : (
        <>
          <dl className="space-y-space-sm text-sm">
            {[
              ['attempts', data.requests],
              ['successful', data.successful],
              ['outputs', data.generated_images],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex flex-wrap items-center justify-between gap-space-xs"
              >
                <dt className="text-fg-muted">{t(key + '.' + label)}</dt>
                <dd className="font-medium tabular-nums">{value}</dd>
              </div>
            ))}
            {(data.cost_usd !== null || !data.estimate) && (
              <div className="flex flex-wrap items-center justify-between gap-space-xs">
                <dt className="text-fg-muted">{t(`${key}.cost`)}</dt>
                <dd className="font-medium tabular-nums">
                  {data.cost_usd === null
                    ? t(`${key}.unknown`)
                    : formatImageCost(i18n.language, data.cost_usd, 'USD')}
                </dd>
              </div>
            )}
          </dl>
          {data.estimate && <PriceEstimate estimate={data.estimate} />}
          {missing > 0 && (data.cost_usd !== null || data.estimate) && (
            <p className="text-sm text-warning-fg">
              {t(`${key}.partial`, { count: missing })}
            </p>
          )}
        </>
      )}
      <p className="text-xs text-fg-muted">
        {data?.estimate && !isError
          ? t(`${key}.referenceHint`)
          : (hint ?? t(`${key}.hint`))}
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="self-end"
        loading={isFetching}
        disabled={isFetching}
        onClick={() => void refetch()}
      >
        <RefreshCw />
        {t('common.refresh')}
      </Button>
    </>
  )
}

export function ImageUsageDialog({
  title,
  label,
  description,
  children,
}: {
  title: string
  label: ReactNode
  description: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={title}
        className="inline-flex min-h-6 shrink-0 items-center gap-space-2xs rounded-radius-sm px-space-xs text-xs text-fg-muted focus-ring hover:bg-fill-hover hover:text-fg"
        onClick={(event) => setTrigger(event.currentTarget)}
      >
        <Activity className="size-icon-xs" aria-hidden />
        {label}
      </button>
      {trigger && (
        <ModalRoot
          open
          onOpenChange={(open) => {
            if (!open) setTrigger(null)
          }}
        >
          <ModalContent
            returnFocus={trigger}
            className="flex max-w-sm flex-col gap-space-md p-space-lg"
          >
            <header className="flex items-start justify-between gap-space-sm">
              <div className="min-w-0">
                <ModalTitle className="text-base font-semibold">
                  {title}
                </ModalTitle>
                <ModalDescription className="text-xs wrap-anywhere text-fg-muted">
                  {description}
                </ModalDescription>
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={t('common.close')}
                onClick={() => setTrigger(null)}
              >
                <X />
              </Button>
            </header>
            {children}
          </ModalContent>
        </ModalRoot>
      )}
    </>
  )
}

function UsageReport({ id }: { id: string }) {
  const query = useImageBatchUsage(id)
  return <ImageUsageReport query={query} />
}

export function BatchUsage({ batch }: { batch: ImageBatch }) {
  const { t, i18n } = useTranslation()
  return (
    <ImageUsageDialog
      title={t(key + '.title')}
      label={t(key + '.button')}
      description={
        <>
          {batch.model_name} ·{' '}
          {new Date(batch.created_at).toLocaleString(i18n.language)}
        </>
      }
    >
      <UsageReport id={batch.id} />
    </ImageUsageDialog>
  )
}
