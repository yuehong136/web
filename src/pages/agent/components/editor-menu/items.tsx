import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Compass,
  Copy,
  Database,
  Download,
  History,
  Link2,
  ListTree,
  MessageSquareText,
  PanelRight,
  Save,
  Share2,
  SquarePen,
  Variable,
} from 'lucide-react'
import {
  ActionMenuGroup,
  ActionMenuItem,
  ActionMenuLabel,
  ActionMenuSeparator,
} from '@/components/ui/action-menu'
import { toast } from '@/lib/toast'
import { copyToClipboard } from '@/lib/utils'
import { PipelineWorkbenchView } from '../../features/pipeline-workbench/types'
import { RuntimeWorkbenchView } from '../../features/runtime-workbench/types'
import {
  isPipelineSummary,
  type RunSummary,
} from '../../hooks/use-runtime-panel'
import { ShareEntry } from '../../share/entry'
import './items.css'

/** What the editor offers; an action that is left out is not in the menu. */
export interface EditorMenuActions {
  agentId: string
  run?: RunSummary
  onOpenRuntime?: (view: string) => void
  onOpenExplore?: () => void
  onOpenVariables?: () => void
  onOpenSettings?: () => void
  onOpenWebhook?: () => void
  onOpenHistory?: () => void
  onExport?: () => void
  /** These have a button of their own while there is room for it. */
  onSave?: () => void
  onShare?: () => void
  onToggleOverview?: () => void
  overviewShown?: boolean
}

interface Entry {
  icon: ReactNode
  label: string
  /** Why it cannot be chosen now. */
  missing?: string
  onSelect?: () => void
  onHighlight?: () => void
}

export function EditorMenuItems({
  agentId,
  run,
  onOpenRuntime,
  onOpenExplore,
  onOpenVariables,
  onOpenSettings,
  onOpenWebhook,
  onOpenHistory,
  onExport,
  onSave,
  onShare,
  onToggleOverview,
  overviewShown,
}: EditorMenuActions) {
  const { t } = useTranslation()
  const pipeline = run && isPipelineSummary(run)
  const openRun = (view: string) => onOpenRuntime && (() => onOpenRuntime(view))
  const notRun = t('agent.editorMenu.notRun')

  const copyId = async () => {
    try {
      await copyToClipboard(agentId)
      toast.success(t('agent.editorMenu.idCopied'))
    } catch {
      toast.error(t('agent.editorMenu.idCopyFailed', { id: agentId }))
    }
  }

  const groups: Array<[label: string, entries: Entry[]]> = [
    [
      t('agent.editorMenu.editing'),
      [
        {
          icon: <Save />,
          label: t('agent.editor.save'),
          onSelect: onSave,
        },
        {
          icon: <Share2 />,
          label: t('agent.editorMenu.share'),
          onSelect: onShare,
          onHighlight: () => void ShareEntry.preload(),
        },
        {
          icon: <PanelRight />,
          label: t(
            overviewShown
              ? 'agent.overview.close'
              : 'agent.editorMenu.showOverview',
          ),
          onSelect: onToggleOverview,
        },
      ],
    ],
    [
      t('agent.editorMenu.runs'),
      pipeline
        ? [
            {
              icon: <ListTree />,
              label: t('agent.overview.steps'),
              missing: run.hasLogs ? undefined : notRun,
              onSelect: openRun(PipelineWorkbenchView.LOG),
            },
            {
              icon: <Database />,
              label: t('agent.overview.result'),
              missing: run.outputAvailable ? undefined : notRun,
              onSelect: openRun(PipelineWorkbenchView.OUTPUT),
            },
          ]
        : [
            {
              icon: <MessageSquareText />,
              label: t('agent.editorMenu.chat'),
              onSelect: openRun(RuntimeWorkbenchView.CONVERSATION),
            },
            {
              icon: <ListTree />,
              label: t('agent.overview.logs'),
              missing: run?.hasLogs ? undefined : notRun,
              onSelect: openRun(RuntimeWorkbenchView.LOG),
            },
            {
              icon: <Compass />,
              label: t('agent.editorMenu.explore'),
              onSelect: onOpenExplore,
            },
          ],
    ],
    [
      t('agent.editorMenu.setup'),
      [
        {
          icon: <SquarePen />,
          label: t('agent.editorMenu.settings'),
          onSelect: onOpenSettings,
        },
        {
          icon: <Variable />,
          label: t('agent.overview.variables'),
          onSelect: onOpenVariables,
        },
      ],
    ],
    [
      t('agent.editorMenu.hand'),
      [
        {
          icon: <History />,
          label: t('agent.delivery.version.history'),
          onSelect: onOpenHistory,
        },
        {
          icon: <Link2 />,
          label: t('agent.editorMenu.webhook'),
          onSelect: onOpenWebhook,
        },
        {
          icon: <Download />,
          label: t('agent.editorMenu.export'),
          onSelect: onExport,
        },
        {
          icon: <Copy />,
          label: t('agent.editorMenu.copyId'),
          onSelect: () => void copyId(),
        },
      ],
    ],
  ]

  return groups
    .map(([label, entries]) => ({
      label,
      entries: entries.filter(({ onSelect }) => onSelect),
    }))
    .filter(({ entries }) => entries.length > 0)
    .map(({ label, entries }, index) => (
      <MenuGroup key={label} label={label} first={index === 0}>
        {entries.map(
          ({ icon, label: name, missing, onSelect, onHighlight }) => (
            <ActionMenuItem
              key={name}
              disabled={!!missing}
              onSelect={onSelect}
              onFocus={onHighlight}
              className="editor-menu-item"
            >
              {icon}
              {name}
              {missing && <small>{missing}</small>}
            </ActionMenuItem>
          ),
        )}
      </MenuGroup>
    ))
}

function MenuGroup({
  label,
  first,
  children,
}: {
  label: string
  first: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <>
      {!first && <ActionMenuSeparator />}
      <ActionMenuGroup aria-labelledby={id}>
        <ActionMenuLabel id={id}>{label}</ActionMenuLabel>
        {children}
      </ActionMenuGroup>
    </>
  )
}
