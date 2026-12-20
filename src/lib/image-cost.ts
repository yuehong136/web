import type { ImageUsageMetrics } from '@/api/image-usage-metrics'

export function unpricedRequests(metrics: ImageUsageMetrics): number {
  return metrics.unknown_costs - (metrics.estimate?.requests ?? 0)
}

export function formatImageCost(
  locale: string,
  amount: number,
  currency: 'USD' | 'CNY',
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: currency === 'USD' ? 'code' : 'narrowSymbol',
    maximumFractionDigits: currency === 'USD' ? 10 : 2,
  }).format(amount)
}
