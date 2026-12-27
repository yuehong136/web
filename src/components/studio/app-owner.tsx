import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { EntityAvatar } from '@/components/patterns/entity-avatar'

interface Owner {
  tenant_id?: string
  nickname?: string | null
  tenant_avatar?: string | null
}

export function AppOwner({ app }: { app: Owner }) {
  const { t } = useTranslation()
  const label = app.nickname?.trim() || app.tenant_id
  if (!label) return null
  return (
    <span
      className="inline-flex max-w-full min-w-0 items-center gap-space-xs align-middle text-xs text-fg-subtle"
      title={label}
    >
      <EntityAvatar
        name={label}
        seed={app.tenant_id}
        src={app.tenant_avatar}
        shape="circle"
        size="2xs"
      />
      <span className="sr-only">{t('common.owner')} </span>
      <span className="truncate">{label}</span>
    </span>
  )
}

export function AppByline({
  app,
  children,
}: {
  app: Owner
  children: ReactNode
}) {
  return (
    <span className="flex w-full min-w-0 items-center justify-between gap-space-sm">
      <AppOwner app={app} />
      <span className="flex max-w-full min-w-0 shrink-0">{children}</span>
    </span>
  )
}

export function AppDescription({
  app,
  description,
}: {
  app: Owner
  description?: string
}) {
  return (
    <span className="flex min-w-0 items-center gap-space-sm">
      {app.nickname || app.tenant_id ? (
        <span className="max-w-[45%] min-w-0">
          <AppOwner app={app} />
        </span>
      ) : null}
      <span className="min-w-0 truncate">{description}</span>
    </span>
  )
}
