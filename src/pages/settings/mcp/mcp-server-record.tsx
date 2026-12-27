import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PageErrorState } from '@/components/patterns/page-states'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useMCPServerRecord } from '@/hooks/use-mcp-request'
import type { MCPServer } from '@/types/mcp'

/**
 * Renders `children` with the stored server once it has been read. A form that
 * edits or tests one must not start from the list, which has no headers.
 */
export function MCPServerRecord({
  id,
  onClose,
  children,
}: {
  id: string
  /** Offers a way out of a dialog that has nothing to show. */
  onClose?: () => void
  children: (server: MCPServer) => ReactNode
}) {
  const { t } = useTranslation()
  const { data, isFetching, refetch } = useMCPServerRecord(id)
  if (data) return children(data)
  if (isFetching)
    return (
      <div className="flex min-h-[240px] items-center justify-center">
        <Spinner size="lg" label={t('common.loading')} stacked />
      </div>
    )
  return (
    <PageErrorState
      compact
      title={t('mcp.servers.loadFailed')}
      action={
        <>
          {onClose ? (
            <Button variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
          ) : null}
          <Button onClick={() => void refetch()}>{t('common.retry')}</Button>
        </>
      }
    />
  )
}
