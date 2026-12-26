import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Download, History, Play, Save } from 'lucide-react'
import { PageHeader } from '@/components/patterns'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { StatusDot } from '@/components/studio/collection-identity'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AgentFlow } from '@/types/agent'
import type { AgentRuntimeStatus } from '../features/runtime-workbench/types'
import { VersionTrigger } from '../version-dialog/entry'
import { RUNTIME_STATUS_LABEL, RUNTIME_STATUS_TONE } from './runtime-status'

export interface AgentEditorHeaderProps {
  flow: Pick<AgentFlow, 'id' | 'avatar'>
  kind: 'agent' | 'workflow'
  title: string
  onTitleChange: (title: string) => void
  /** Where the draft stands, e.g. `SaveStatus`. */
  saveStatus: ReactNode
  runtimeStatus: AgentRuntimeStatus
  saving: boolean
  onBack: () => void
  onSave: () => void
  onOpenHistory?: () => void
  onExport: () => void
  onRun: () => void
}

/**
 * The canvas header: back, the agent's identity with its editable name,
 * save and run status, then export, save and run.
 */
export function AgentEditorHeader({
  flow,
  kind,
  title,
  onTitleChange,
  saveStatus,
  runtimeStatus,
  saving,
  onBack,
  onSave,
  onOpenHistory,
  onExport,
  onRun,
}: AgentEditorHeaderProps) {
  const { t } = useTranslation()
  return (
    <PageHeader
      compact
      align="center"
      surface="plain"
      wrapActions
      // Undo still works right after a press on Save.
      data-canvas-keys=""
      className="min-h-13 border-b border-line bg-surface px-space-sm py-space-xs"
      leading={
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('agent.editor.back')}
          title={t('agent.editor.back')}
          onClick={onBack}
        >
          <ArrowLeft className="size-icon-md" />
        </Button>
      }
      title={
        <span className="flex max-w-xl min-w-0 items-center gap-space-sm">
          <EntityAvatar
            name={title}
            src={flow.avatar}
            seed={flow.id}
            badge={kind}
          />
          <Input
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            aria-label={t('agent.editor.nameLabel')}
            placeholder={t('agent.editor.namePlaceholder')}
            className="h-9 min-w-48 text-base font-semibold"
          />
        </span>
      }
      description={
        <span className="flex min-w-0 flex-wrap items-center gap-x-space-md">
          {saveStatus}
          <span className="min-w-0 truncate text-fg-subtle">
            {t('agent.editor.assetId', { id: flow.id })}
          </span>
        </span>
      }
      actions={
        <>
          <StatusDot
            tone={RUNTIME_STATUS_TONE[runtimeStatus]}
            label={t(RUNTIME_STATUS_LABEL[runtimeStatus])}
            className="mr-space-xs"
          />
          {onOpenHistory && (
            <VersionTrigger
              variant="ghost"
              className="px-space-sm"
              aria-label={t('agent.delivery.version.history')}
              title={t('agent.delivery.version.history')}
              onOpen={onOpenHistory}
            >
              <History aria-hidden className="size-icon-md" />
              <span className="hidden xl:inline">
                {t('agent.delivery.version.history')}
              </span>
            </VersionTrigger>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('agents.exportJson')}
            title={t('agents.exportJson')}
            onClick={onExport}
          >
            <Download className="size-icon-md" />
          </Button>
          <Button variant="outline" onClick={onSave} disabled={saving}>
            <Save className="mr-space-xs size-icon-sm" />
            {saving ? t('common.saving') : t('agent.editor.save')}
          </Button>
          <Button onClick={onRun}>
            <Play className="mr-space-xs size-icon-sm" />
            {t('agent.editor.run')}
          </Button>
        </>
      }
    />
  )
}
