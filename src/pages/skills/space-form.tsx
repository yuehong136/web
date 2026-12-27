import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CreateDialog } from '@/components/patterns/create-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

export interface SpaceFields {
  name: string
  description: string
}

/** Names a skill space or changes its name; shared by both skill services. */
export function SpaceForm({
  space,
  pending,
  locked = false,
  error,
  onSave,
  onClose,
  children,
}: {
  space?: Partial<SpaceFields>
  pending: boolean
  /** Whether it was created is not known: sending it again could be twice. */
  locked?: boolean
  error?: string
  onSave: (fields: SpaceFields) => void
  onClose: () => void
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const descriptionId = useId()
  const [name, setName] = useState(space?.name || '')
  const [description, setDescription] = useState(space?.description || '')
  const [missing, setMissing] = useState(false)
  const disabled = pending || locked
  return (
    <CreateDialog
      onClose={onClose}
      title={t(space ? 'skills.editSpace' : 'skills.createSpace')}
      description={t('skills.spaceDescription')}
      submitLabel={t(space ? 'skills.save' : 'skills.createSpace')}
      pending={pending}
      submitDisabled={locked}
      onSubmit={() => {
        setMissing(!name.trim())
        if (name.trim()) onSave({ name, description })
      }}
      error={
        locked ? (
          <>
            <p>{error}</p>
            <p>{t('skills.createUnknown')}</p>
          </>
        ) : (
          error
        )
      }
    >
      <Input
        label={t('skills.name')}
        name="name"
        maxLength={128}
        value={name}
        disabled={disabled}
        onChange={(event) => {
          setName(event.target.value)
          setMissing(false)
        }}
        error={missing ? t('skills.nameRequired') : undefined}
      />
      <div className="flex flex-col gap-space-xs">
        <Label htmlFor={descriptionId}>{t('skills.description')}</Label>
        <Textarea
          id={descriptionId}
          name="description"
          value={description}
          disabled={disabled}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
      {children}
    </CreateDialog>
  )
}
