import { useCallback, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, PanelRight, Play, Save, Share2 } from 'lucide-react'
import { WorkbenchBar } from '@/components/layout/workbench-header'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { StatusDot } from '@/components/patterns/status-dot'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AgentFlow } from '@/types/agent'
import { AgentRuntimeStatus } from '../features/runtime-workbench/types'
import { ShareTrigger } from '../share/entry'
import { EditorMenu } from './editor-menu'
import type { EditorMenuActions } from './editor-menu/items'
import {
  ProblemCount,
  PublicationState,
  PublishButton,
  type Published,
} from './publication-state'
import { RUNTIME_STATUS_LABEL, RUNTIME_STATUS_TONE } from './runtime-status'
import './agent-editor-header.css'

/** In pixels: less than this and the quiet actions move into the menu. */
const ROOM_FOR_ALL = 800

export interface AgentEditorHeaderProps {
  flow: Pick<AgentFlow, 'id' | 'avatar'> & Published
  kind: 'agent' | 'workflow'
  title: string
  onTitleChange: (title: string) => void
  /** Where the draft stands, e.g. `SaveStatus`. */
  saveStatus: ReactNode
  runtimeStatus: AgentRuntimeStatus
  saving: boolean
  /** Without it Save keeps its button on the narrowest page. */
  autosaves?: boolean
  /** What the checks found in the draft. */
  problems: number
  onBack?: () => void
  onSave: () => void
  onRun?: () => void
  onPublish?: () => void
  onShare?: () => void
  overview?: {
    /** The id of the overview. */
    id: string
    shown: boolean
    onToggle: () => void
  }
  menu: Omit<
    EditorMenuActions,
    'agentId' | 'onSave' | 'onShare' | 'onToggleOverview' | 'overviewShown'
  >
}

/**
 * The canvas header: back, the agent's identity with its editable name, how
 * the draft stands, then share, run and publish. All else is in the menu.
 */
export function AgentEditorHeader({
  flow,
  kind,
  title,
  onTitleChange,
  saveStatus,
  runtimeStatus,
  saving,
  autosaves = false,
  problems,
  onBack,
  onSave,
  onRun,
  onPublish,
  onShare,
  overview,
  menu,
}: AgentEditorHeaderProps) {
  const { t } = useTranslation()
  const [narrow, setNarrow] = useState(false)
  // Runs once the bar is in place, which in the shell is after this mounts.
  const measure = useCallback((bar: HTMLDivElement) => {
    const read = () => {
      const { width } = bar.getBoundingClientRect()
      if (width) setNarrow(width < ROOM_FOR_ALL)
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])
  const savesInMenu = narrow && autosaves
  const alerts = !onPublish && !overview?.shown ? problems : 0

  return (
    // Undo still works right after a press on Save.
    <WorkbenchBar
      ref={measure}
      data-canvas-keys=""
      data-narrow={narrow || undefined}
      className="editor-header"
    >
      {onBack && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('agent.editor.back')}
          title={t('agent.editor.back')}
          onClick={onBack}
        >
          <ArrowLeft className="size-icon-md" />
        </Button>
      )}
      {!narrow && (
        <EntityAvatar
          name={title}
          src={flow.avatar}
          seed={flow.id}
          badge={kind}
        />
      )}
      <div className="editor-identity">
        <h1 className="flex max-w-full min-w-0">
          <Input
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            aria-label={t('agent.editor.nameLabel')}
            placeholder={t('agent.editor.namePlaceholder')}
            // Reads as the name of the page, and shows that it can be changed.
            className="editor-name field-sizing-content h-6 min-h-0 w-auto border-transparent bg-transparent px-space-sm text-base font-semibold text-ellipsis hover:bg-fill-hover focus:border-line-focus focus:bg-surface"
          />
        </h1>
        <p className="editor-state">
          {runtimeStatus !== AgentRuntimeStatus.IDLE && (
            <StatusDot
              tone={RUNTIME_STATUS_TONE[runtimeStatus]}
              label={t(RUNTIME_STATUS_LABEL[runtimeStatus])}
              className="shrink-0"
            />
          )}
          {saveStatus}
          {onPublish && !narrow && <PublicationState flow={flow} />}
        </p>
      </div>
      <div className="editor-actions">
        {overview && !narrow && (
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={overview.shown}
            aria-controls={overview.id}
            aria-label={
              alerts
                ? t('agent.publication.withProblems', {
                    label: t('agent.overview.title'),
                    count: alerts,
                  })
                : t('agent.overview.title')
            }
            title={t(
              overview.shown
                ? 'agent.overview.close'
                : 'agent.editorMenu.showOverview',
            )}
            data-overview-toggle=""
            className="relative"
            onClick={overview.onToggle}
          >
            <PanelRight aria-hidden className="size-icon-md" />
            {alerts > 0 && (
              <ProblemCount count={alerts} className="absolute top-0 right-0" />
            )}
          </Button>
        )}
        {!savesInMenu && (
          <Button
            variant="ghost"
            size={narrow ? 'icon' : 'default'}
            aria-label={narrow ? t('agent.editor.save') : undefined}
            title={narrow ? t('agent.editor.save') : undefined}
            // Not disabled while it saves: the focus would leave the bar.
            aria-disabled={saving || undefined}
            onClick={saving ? undefined : onSave}
          >
            <Save aria-hidden />
            {!narrow && (saving ? t('common.saving') : t('agent.editor.save'))}
          </Button>
        )}
        {onShare && !narrow && (
          <ShareTrigger variant="outline" onOpen={onShare}>
            <Share2 aria-hidden />
            {t('agent.editorMenu.share')}
          </ShareTrigger>
        )}
        {onRun && (
          <Button
            variant={onPublish ? 'outline' : 'default'}
            size={narrow && onPublish ? 'icon' : 'default'}
            aria-label={narrow ? t('agent.editor.run') : undefined}
            title={narrow ? t('agent.editor.run') : undefined}
            onClick={onRun}
          >
            <Play aria-hidden />
            {!(narrow && onPublish) && t('agent.editor.run')}
          </Button>
        )}
        {onPublish && (
          <PublishButton flow={flow} problems={problems} onOpen={onPublish} />
        )}
        <EditorMenu
          {...menu}
          agentId={flow.id}
          onSave={savesInMenu ? onSave : undefined}
          onShare={narrow ? onShare : undefined}
          onToggleOverview={narrow ? overview?.onToggle : undefined}
          overviewShown={overview?.shown}
        />
      </div>
    </WorkbenchBar>
  )
}
