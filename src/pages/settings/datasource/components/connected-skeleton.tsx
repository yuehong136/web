import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'

/** Connected sources while they load, card for card in their final size. */
export function ConnectedSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{t('datasource.loadingList')}</span>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-space-xs mb-space-sm h-3 w-20" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(17.5rem,100%),1fr))] gap-space-base">
        {['w-2/5', 'w-3/5', 'w-1/2'].map((width) => (
          <div
            key={width}
            className="flex flex-col gap-space-sm rounded-radius-xl border border-line-subtle p-space-md"
          >
            <div className="flex items-start gap-space-sm">
              <Skeleton className="size-10 shrink-0 rounded-radius-lg" />
              <div className="flex min-w-0 flex-1 flex-col gap-space-sm pt-space-xs">
                <Skeleton className={`h-3.5 ${width}`} />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <div className="border-t border-line-subtle pt-space-sm">
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
