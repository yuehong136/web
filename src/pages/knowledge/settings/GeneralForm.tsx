import { useRef, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { Upload } from 'lucide-react'
import { PermissionFormField } from '@/components/forms/KnowledgeFormFields'
import { StackedField } from '@/components/forms/stacked-field'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useModelOwner, useSharedModelOwner } from '@/hooks/model-owner'
import { useFetchJoinedTeams } from '@/hooks/use-team-request'
import { toast } from '@/lib/toast'
import { TenantRole } from '@/types/team'

/** The backend refuses the whole update for a picture of another type. */
const AVATAR_TYPES = ['image/png', 'image/jpeg']

/** What the knowledge base is called, and who may use it. */
export function GeneralForm({
  avatarSeed,
}: {
  /** Knowledge base id, so the preview keeps the list's avatar tone. */
  avatarSeed?: string
}) {
  const { t } = useTranslation()
  const form = useFormContext()
  const { tenantId } = useModelOwner()
  const shared = useSharedModelOwner()
  const { joinedTeams } = useFetchJoinedTeams({ enabled: shared && !!tenantId })
  const canChangeAccess =
    !shared ||
    joinedTeams.some(
      (team) => team.tenant_id === tenantId && team.role === TenantRole.Owner,
    )
  const fileInput = useRef<HTMLInputElement>(null)
  const [avatar, name] = useWatch({
    control: form.control,
    name: ['avatar', 'name'],
  })
  const text = (key: string) => t(`knowledge.settings.fields.${key}`)

  const readAvatar = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error(text('avatarTip'))
      return
    }
    const reader = new FileReader()
    reader.onload = () => form.setValue('avatar', reader.result as string)
    reader.readAsDataURL(file)
  }

  return (
    <>
      <div className="flex items-center gap-space-md">
        <EntityAvatar
          name={name}
          src={avatar}
          seed={avatarSeed}
          size="xl"
          kind="knowledge"
          tone="kind"
        />
        <div className="space-y-space-xs">
          {/* eslint-disable-next-line no-restricted-syntax -- hidden file input: @/components/ui/input has no type="file" hidden + ref-click pattern */}
          <input
            ref={fileInput}
            type="file"
            accept={AVATAR_TYPES.join()}
            onChange={readAvatar}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInput.current?.click()}
          >
            <Upload aria-hidden="true" />
            {text('uploadAvatar')}
          </Button>
          <p className="text-xs text-fg-subtle">{text('avatarTip')}</p>
        </div>
      </div>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <StackedField required label={text('name')}>
            <Input {...field} placeholder={text('namePlaceholder')} />
          </StackedField>
        )}
      />
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <StackedField label={text('description')}>
            <Textarea
              {...field}
              placeholder={text('descriptionPlaceholder')}
              rows={3}
              className="resize-y"
            />
          </StackedField>
        )}
      />
      <PermissionFormField readOnly={!canChangeAccess} />
    </>
  )
}
