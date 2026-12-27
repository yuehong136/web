import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'
import { HistorySkeleton } from './logs-table'

/** A data source while it loads: its state, runs and settings. */
export function DetailSkeleton() {
  const { t } = useTranslation()
  return (
    <div aria-busy="true" className="h-full overflow-hidden">
      <span role="status" className="sr-only">
        {t('datasource.loadingDetail')}
      </span>
      <div className="ds-detail mx-auto flex w-full flex-col gap-space-xl p-space-md sm:px-space-xl">
        <div className="flex items-start gap-space-base rounded-radius-xl border border-line-subtle p-space-md">
          <Skeleton className="size-10 shrink-0 rounded-radius-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-space-sm">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-64 max-w-full" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
        <div className="flex flex-col gap-space-sm">
          <Skeleton className="h-6 w-20" />
          <HistorySkeleton />
        </div>
      </div>
    </div>
  )
}

/** The settings while they are read again, laid out like the form itself. */
export function SettingsSkeleton() {
  const { t } = useTranslation()
  return (
    <div aria-busy="true">
      <output className="sr-only">{t('datasource.loadingDetail')}</output>
      <div className="form-sections">
        {[3, 2].map((fields) => (
          <div key={fields} className="form-section border-line-subtle">
            <div className="flex flex-col gap-space-xs">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-3 w-40 max-w-full" />
            </div>
            <div className="min-w-0 space-y-4">
              {Array.from({ length: fields }, (_, index) => (
                <div key={index} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
