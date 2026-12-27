import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { skillsAPI } from '@/api/skills'
import { APIError } from '@/api/client'
import type { SkillSpace } from '@/api/skill-types'
import { useSkillAction } from '@/hooks/use-skill-request'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useSkillErrorText } from './skill-shared'
import { SpaceForm } from './space-form'

export function SkillSpaceDialog({
  space,
  sessionSpaces = false,
  onClose,
}: {
  space?: SkillSpace
  sessionSpaces?: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const privateId = useId()
  const helpId = useId()
  const [personal, setPersonal] = useState(false)
  const action = useSkillAction()
  const failure = useSkillErrorText(action.error)
  const unknownCreation =
    !space &&
    !!action.error &&
    (!(action.error instanceof APIError) ||
      action.error.status < 400 ||
      action.error.status === 408 ||
      action.error.status >= 500)
  return (
    <SpaceForm
      space={space}
      pending={action.isPending}
      locked={unknownCreation}
      error={failure}
      onClose={onClose}
      onSave={({ name, description }) => {
        const data = { name: name.trim(), description }
        action.mutate(
          () =>
            space
              ? skillsAPI.updateSpace(space.id, {
                  ...data,
                  revision: space.revision,
                })
              : skillsAPI.createSpace(
                  personal ? { ...data, session_only: true } : data,
                ),
          { onSuccess: onClose },
        )
      }}
    >
      {!space && (sessionSpaces || personal) && (
        <div className="flex items-start gap-space-sm rounded-radius-md border border-line-subtle p-space-md">
          <Checkbox
            id={privateId}
            aria-describedby={helpId}
            disabled={action.isPending || unknownCreation}
            checked={personal}
            onCheckedChange={setPersonal}
          />
          <div className="min-w-0">
            <Label htmlFor={privateId}>{t('skills.sessionOnly')}</Label>
            <p id={helpId} className="mt-space-xs text-xs text-fg-muted">
              {t('skills.sessionAccess')}
            </p>
          </div>
        </div>
      )}
      {space?.session_only && (
        <p className="text-sm text-fg-muted">{t('skills.sessionOnly')}</p>
      )}
    </SpaceForm>
  )
}
