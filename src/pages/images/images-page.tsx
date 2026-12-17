import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router-dom'
import {
  WorkbenchHeaderSlot,
  useWorkbenchHeader,
} from '@/components/layout/workbench-header'
import { useAuthStore } from '@/stores/auth'
import { DrawingWorkspace } from './drawing-workspace'

export function ImagesPage() {
  const owner = useAuthStore((state) => state.user?.id)
  const tenant = useAuthStore((state) => state.tenant?.id)
  const [params] = useSearchParams()
  const location = useLocation()
  const { t } = useTranslation()
  const { bindRoot, placement, target } = useWorkbenchHeader('title')
  const heading = (
    <h1 className="truncate text-base font-semibold">
      {t('layout.pageTitles.images')}
    </h1>
  )
  return (
    <div
      ref={bindRoot}
      className="@container h-full min-h-0 overflow-y-auto text-fg"
    >
      <WorkbenchHeaderSlot
        placement={placement}
        target={target}
        inline={heading}
      >
        {heading}
      </WorkbenchHeaderSlot>
      <DrawingWorkspace
        key={[owner, tenant, location.key].join(':')}
        reference={params.get('reference')}
      />
    </div>
  )
}
