import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react'
import { APIError } from '@/api/client'
import type { UseQueryResult } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'

function loadError(error: unknown) {
  if (error instanceof APIError) {
    switch (error.status) {
      case 400:
        return 'invalid'
      case 403:
        return 'denied'
      case 404:
        return 'missing'
      case 501:
        return 'unsupported'
    }
  }
  return 'loadFailed'
}

export function ProviderDisclosure({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const DisclosureIcon = open ? ChevronDown : ChevronRight
  return (
    <div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        leftIcon={<DisclosureIcon aria-hidden className="size-icon-xs" />}
      >
        {title}
      </Button>
      <div id={id} hidden={!open}>
        {open && children}
      </div>
    </div>
  )
}

export function ProviderResult<T>({
  query,
  section,
  children,
}: {
  query: UseQueryResult<T>
  section: 'providerTasks' | 'providerBalance' | 'providerTaskDetail'
  children: (data: T) => ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div
      className="space-y-space-xs rounded-radius-md bg-sunken px-space-md py-space-sm text-sm"
      aria-busy={query.isFetching}
    >
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <p className="min-w-0 flex-1 basis-36 text-xs text-fg-muted">
          {t(`settings.models.${section}.description`)}
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          loading={query.isFetching}
          onClick={() => void query.refetch()}
          leftIcon={<RefreshCw aria-hidden className="size-icon-xs" />}
        >
          {t(query.isError ? 'common.retry' : 'common.refresh')}
        </Button>
      </div>
      {query.isError ? (
        <p role="alert" className="text-danger-fg">
          {t(`settings.models.${section}.${loadError(query.error)}`)}
        </p>
      ) : query.isPending ? (
        <output>{t('common.loading')}</output>
      ) : (
        children(query.data)
      )}
    </div>
  )
}
