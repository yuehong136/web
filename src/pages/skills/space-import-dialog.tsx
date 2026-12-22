import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import type { AcceptedSkillOperation } from '@/api/skill-types'
import { SkillUploadDialog } from './skill-upload-dialog'

const SkillImport = lazy(() =>
  import('./skill-import').then((m) => ({ default: m.SkillImport })),
)

interface Props {
  space: string
  spaceName: string
  reviewed: boolean
  onClose: () => void
  onAccepted: (operation: AcceptedSkillOperation) => void
}

/** Both entry points use the capability advertised by the configured asset service. */
export function SpaceImportDialog({ reviewed, spaceName, ...props }: Props) {
  const { t } = useTranslation()
  if (!reviewed) return <SkillUploadDialog {...props} />
  return (
    <Suspense fallback={<output>{t('skills.loading')}</output>}>
      <SkillImport {...props} spaceName={spaceName} />
    </Suspense>
  )
}
