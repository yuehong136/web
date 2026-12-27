import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CircleSlash2 } from 'lucide-react'
import { PageEmptyState } from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'

/** What an old link opens when this memory does not offer the function. */
export function MemoryUnavailable({
  memoryId,
  children,
}: {
  memoryId: string
  children: string
}) {
  const { t } = useTranslation()
  return (
    <PageEmptyState
      icon={<CircleSlash2 aria-hidden="true" className="size-icon-lg" />}
      title={t('memory.common.unavailable')}
      description={children}
      action={
        <Button asChild variant="outline">
          <Link to={`/memory/${encodeURIComponent(memoryId)}`}>
            {t('memory.recovery.openMemory')}
          </Link>
        </Button>
      }
    />
  )
}
