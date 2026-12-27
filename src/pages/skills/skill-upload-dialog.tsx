import { v4 as uuidv4 } from 'uuid'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Archive, Folder } from 'lucide-react'
import { skillsAPI } from '@/api/skills'
import type { AcceptedSkillOperation } from '@/api/skill-types'
import { useSkillAction } from '@/hooks/use-skill-request'
import { useSuggestedName } from '@/hooks/use-suggested-name'
import { CreateDialog } from '@/components/patterns/create-dialog'
import { TypeCards } from '@/components/patterns/type-cards'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SkillPackageField } from './skill-package-field'
import {
  prepareSkillDirectory,
  suggestSkillName,
  uploadFields,
} from './skill-upload-package'
import { useSkillErrorText } from './skill-shared'

const { name: nameRule, version: versionRule } = uploadFields.shape

export function SkillUploadDialog({
  space,
  onClose,
  onAccepted,
}: {
  space: string
  onClose: () => void
  onAccepted: (operation: AcceptedSkillOperation) => void
}) {
  const { t } = useTranslation()
  const activateId = useId()
  const [kind, setKind] = useState<'zip' | 'directory'>('zip')
  const [files, setFiles] = useState<File[]>([])
  const { name, setName, suggest } = useSuggestedName()
  const [version, setVersion] = useState('1.0.0')
  const [activate, setActivate] = useState(false)
  // Problems show from the first attempt on, and go as they are put right.
  const [tried, setTried] = useState(false)
  const [requestKey, setRequestKey] = useState(() => uuidv4())
  const action = useSkillAction(onAccepted)
  const failure = useSkillErrorText(action.error)
  /** Another request from here on: a repeated one must be the same. */
  const changed = () => {
    setRequestKey(uuidv4())
    action.reset()
  }

  const fields = { name, version }
  const nameProblem = tried && !nameRule.safeParse(name).success
  const versionProblem = tried && !versionRule.safeParse(version).success

  const choose = (next: File[]) => {
    setFiles(next)
    changed()
    if (next.length) suggest(suggestSkillName(next))
  }

  const submit = () => {
    setTried(true)
    if (!files.length || !uploadFields.safeParse(fields).success) return
    action.mutate(
      async () => {
        if (kind === 'zip')
          return skillsAPI.install(
            space,
            { ...fields, activate },
            files,
            true,
            requestKey,
          )
        const prepared = await prepareSkillDirectory(
          files,
          name,
          version,
          activate,
        )
        return skillsAPI.install(
          space,
          prepared.manifest,
          prepared.files,
          false,
          requestKey,
        )
      },
      { onSuccess: onClose },
    )
  }

  return (
    <CreateDialog
      onClose={onClose}
      size="lg"
      title={t('skills.upload')}
      description={t('skills.uploadDescription')}
      submitLabel={t('skills.install')}
      pending={action.isPending}
      onSubmit={submit}
      error={failure}
    >
      <TypeCards
        label={t('skills.imports.source')}
        value={kind}
        onChange={(next) => {
          setKind(next)
          setFiles([])
          changed()
        }}
        cards={[
          {
            value: 'zip',
            icon: <Archive />,
            tone: 'bg-avatar-2-bg text-avatar-2-fg',
            label: t('skills.imports.zip'),
            description: t('skills.imports.zipPurpose'),
          },
          {
            value: 'directory',
            icon: <Folder />,
            tone: 'bg-avatar-5-bg text-avatar-5-fg',
            label: t('skills.imports.directory'),
            description: t('skills.imports.directoryPurpose'),
          },
        ]}
      />
      <SkillPackageField
        kind={kind}
        description={t('skills.packageRules')}
        files={files}
        onChange={choose}
        disabled={action.isPending}
        error={
          tried && !files.length
            ? t(
                kind === 'zip'
                  ? 'common.fileDrop.required'
                  : 'common.fileDrop.requiredFolder',
              )
            : undefined
        }
      />
      <div className="grid gap-space-lg sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Input
          label={t('skills.name')}
          name="name"
          autoComplete="off"
          spellCheck={false}
          maxLength={64}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            changed()
          }}
          error={nameProblem ? t('skills.badName') : undefined}
          helpText={t('skills.nameHint')}
        />
        <Input
          label={t('skills.version')}
          name="version"
          autoComplete="off"
          spellCheck={false}
          value={version}
          onChange={(event) => {
            setVersion(event.target.value)
            changed()
          }}
          error={versionProblem ? t('skills.imports.badVersion') : undefined}
        />
      </div>
      <Label
        htmlFor={activateId}
        className="flex items-center gap-space-sm text-sm"
      >
        <Checkbox
          id={activateId}
          checked={activate}
          disabled={action.isPending}
          onCheckedChange={(value) => {
            setActivate(value === true)
            changed()
          }}
        />
        {t('skills.activateOnInstall')}
      </Label>
    </CreateDialog>
  )
}
