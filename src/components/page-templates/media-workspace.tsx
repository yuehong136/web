import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router-dom'
import {
  WorkbenchHeaderSlot,
  useWorkbenchHeader,
} from '@/components/layout/workbench-header'
import { useAuthStore } from '@/stores/auth'
import { Fragment, type ReactNode } from 'react'
import './media-workspace.css'

export function MediaWorkspace({
  kind,
  children,
}: {
  kind: 'images' | 'videos'
  children: (reference: string | null) => ReactNode
}) {
  const owner = useAuthStore((state) => state.user?.id)
  const tenant = useAuthStore((state) => state.tenant?.id)
  const [params] = useSearchParams()
  const location = useLocation()
  const { t } = useTranslation()
  const { bindRoot, placement, target } = useWorkbenchHeader('title')
  const heading = (
    <h1 className="truncate text-base font-semibold">
      {t('layout.pageTitles.' + kind)}
    </h1>
  )
  return (
    <div
      ref={bindRoot}
      className={
        kind === 'images'
          ? '@container flex h-full min-h-0 flex-col overflow-hidden text-fg'
          : '@container h-full min-h-0 overflow-y-auto text-fg'
      }
    >
      <WorkbenchHeaderSlot
        placement={placement}
        target={target}
        inline={heading}
      >
        {heading}
      </WorkbenchHeaderSlot>
      <Fragment key={[owner, tenant, location.key].join(':')}>
        {children(params.get(kind === 'images' ? 'reference' : 'frame'))}
      </Fragment>
    </div>
  )
}
