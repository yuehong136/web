import { useTranslation } from 'react-i18next'
import { Pencil, Save } from 'lucide-react'
import { PageHeader } from '@/components/patterns'
import { Button } from '@/components/ui/button'
import { useIsPhone } from '@/hooks/use-media-query'
import type { AppConfig } from '../types'
import type { SaveStatus } from '../editor-state'
import { EntityAvatar } from '@/components/patterns/entity-avatar'

export interface EditorHeaderProps {
  config: Pick<AppConfig, 'name' | 'icon'>
  /** App id, so the monogram keeps the tone it has in the Studio list. */
  avatarSeed?: string
  saving: boolean
  status: SaveStatus
  /** The saved app is not there yet: its name and state are not known. */
  disabled?: boolean
  onEdit: () => void
  onSave: () => unknown
  onBack: () => void
}
export function EditorHeader({
  config,
  avatarSeed,
  saving,
  status,
  disabled,
  onEdit,
  onSave,
  onBack,
}: EditorHeaderProps) {
  const { t } = useTranslation()
  // On wide screens the pencil sits next to the name.
  const phone = useIsPhone()
  const name = disabled ? t('layout.pageTitles.studioEditor') : config.name
  return (
    <PageHeader
      title={
        <span className="flex min-w-0 items-center gap-space-sm">
          <EntityAvatar name={name} src={config.icon} seed={avatarSeed} />
          <span className="min-w-0 truncate" title={name}>
            {name}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('studio.editor.editInfo')}
            title={t('studio.editor.editInfo')}
            disabled={disabled}
            onClick={onEdit}
          >
            <Pencil className="size-icon-sm" />
          </Button>
        </span>
      }
      phoneTitle={name}
      back={{ label: t('studio.editor.back'), onSelect: onBack }}
      status={
        disabled ? undefined : (
          <span
            className={`inline-block max-w-48 text-xs ${status === 'failed' || status === 'unconfirmed' ? 'text-danger-fg' : 'text-fg-muted'}`}
          >
            {t(`studio.editor.${status}`)}
          </span>
        )
      }
      actions={[
        phone && {
          key: 'edit',
          label: t('studio.editor.editInfo'),
          icon: <Pencil aria-hidden="true" />,
          disabled,
          onSelect: onEdit,
        },
        {
          key: 'save',
          label: t('studio.editor.save'),
          icon: <Save className="mr-space-xs size-icon-sm" />,
          size: 'sm',
          primary: true,
          pending: saving,
          disabled: disabled || saving,
          onSelect: () => void onSave(),
        },
      ]}
    />
  )
}
