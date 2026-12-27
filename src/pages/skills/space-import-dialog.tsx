import { useEffect } from 'react'
import type { AcceptedSkillOperation } from '@/api/skill-types'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { prefersLessData, whenSettled } from '@/lib/idle'

const SkillImport = lazyPanel(
  async () => ({ default: (await import('./skill-import')).SkillImport }),
  <></>,
)
const SkillUploadDialog = lazyPanel(
  async () => ({
    default: (await import('./skill-upload-dialog')).SkillUploadDialog,
  }),
  <></>,
)

/** Fetches the dialog once the page is there, so that it opens at once. */
export function useWarmImport(reviewed: boolean | undefined) {
  useEffect(() => {
    if (reviewed === undefined || prefersLessData()) return
    return whenSettled(
      () => void (reviewed ? SkillImport : SkillUploadDialog).preload(),
    )
  }, [reviewed])
}

interface Props {
  space: string
  spaceName: string
  reviewed: boolean
  onClose: () => void
  onAccepted: (operation: AcceptedSkillOperation) => void
}

/** Both entry points use the capability advertised by the configured asset service. */
export function SpaceImportDialog({ reviewed, spaceName, ...props }: Props) {
  return reviewed ? (
    <SkillImport {...props} spaceName={spaceName} />
  ) : (
    <SkillUploadDialog {...props} />
  )
}
