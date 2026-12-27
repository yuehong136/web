import type { CoreSpace } from '@/api/skill-core-types'
import { skillCoreAPI } from '@/api/skill-core'
import { useCoreAction } from '@/hooks/use-skill-core-request'
import { useSkillErrorText } from '../skill-shared'
import { SpaceForm } from '../space-form'

export function CoreSpaceDialog({
  space,
  onClose,
}: {
  space?: CoreSpace
  onClose: () => void
}) {
  const action = useCoreAction()
  return (
    <SpaceForm
      space={space}
      pending={action.isPending}
      locked={!space && !!action.error}
      error={useSkillErrorText(action.error)}
      onClose={onClose}
      onSave={(values) =>
        action.mutate(
          () =>
            space
              ? skillCoreAPI.updateSpace(space.id, values)
              : skillCoreAPI.createSpace(values),
          { onSuccess: onClose },
        )
      }
    />
  )
}
