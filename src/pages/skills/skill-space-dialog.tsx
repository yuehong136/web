import { Label } from '@/components/ui/label'
import { useId, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { skillsAPI } from '@/api/skills'
import { APIError } from '@/api/client'
import type { SkillSpace } from '@/api/skill-types'
import { useSkillAction } from '@/hooks/use-skill-request'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { SkillError } from './skill-shared'

const schema = z.object({
  name: z.string().trim().min(1).max(128),
  description: z.string(),
})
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
  const descriptionId = useId()
  const privateId = useId()
  const helpId = useId()
  const [personal, setPersonal] = useState(false)
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: space?.name || '',
      description: space?.description || '',
    },
  })
  const action = useSkillAction()
  const unknownCreation =
    !space &&
    !!action.error &&
    (!(action.error instanceof APIError) ||
      action.error.status < 400 ||
      action.error.status === 408 ||
      action.error.status >= 500)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !action.isPending) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t(space ? 'skills.editSpace' : 'skills.createSpace')}
          </DialogTitle>
          <DialogDescription>{t('skills.subtitle')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit((data) =>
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
            ),
          )}
          className="flex flex-col gap-space-base px-space-lg"
        >
          <Input
            disabled={action.isPending || unknownCreation}
            label={t('skills.name')}
            {...form.register('name')}
            required
            error={
              form.formState.errors.name
                ? t('skills.errors.HTTP_422')
                : undefined
            }
          />
          <Label htmlFor={descriptionId} className="text-sm">
            {t('skills.description')}
            <Textarea
              disabled={action.isPending || unknownCreation}
              id={descriptionId}
              {...form.register('description')}
            />
          </Label>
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
          <SkillError error={action.error} />
          {unknownCreation && (
            <output className="text-sm text-warning-fg">
              {t('skills.createUnknown')}
            </output>
          )}
          <DialogFooter className="-mx-space-lg">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={action.isPending}
            >
              {t('skills.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={action.isPending || unknownCreation}
            >
              {t('skills.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
