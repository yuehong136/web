import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Copy,
  Download,
  FilePenLine,
  History,
  MessageSquare,
  MoreHorizontal,
  PencilRuler,
  Tag,
  Trash2,
} from 'lucide-react'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuSeparator,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import type { AgentFlow } from '@/types/agent'

export interface AgentActionProps {
  flow: AgentFlow
  onOpen: (flow: AgentFlow) => void
  onDelete?: (flow: AgentFlow) => void
  onDuplicate?: (flow: AgentFlow) => void
  onRename?: (flow: AgentFlow) => void
  onChat?: (flow: AgentFlow) => void
  onViewLogs?: (flow: AgentFlow) => void
  onEditTags?: (flow: AgentFlow) => void
  onExport?: (flow: AgentFlow) => void
}

interface Action {
  key: string
  label: string
  icon: ReactNode
  run?: (flow: AgentFlow) => void
  /** Also a button beside the menu, under the pointer or the focus. */
  quick?: boolean
}

export function AgentActions({
  flow,
  title,
  onOpen,
  onDelete,
  onDuplicate,
  onRename,
  onChat,
  onViewLogs,
  onEditTags,
  onExport,
}: AgentActionProps & { title: string }) {
  const { t } = useTranslation()
  const all: Action[] = [
    {
      key: 'open',
      label: t('agents.openEditor'),
      icon: <PencilRuler />,
      run: onOpen,
    },
    {
      key: 'chat',
      label: t('agents.chat'),
      icon: <MessageSquare />,
      run: onChat,
      quick: true,
    },
    {
      key: 'logs',
      label: t('agents.viewLogs'),
      icon: <History />,
      run: onViewLogs,
      quick: true,
    },
    {
      key: 'rename',
      label: t('agents.rename'),
      icon: <FilePenLine />,
      run: onRename,
    },
    {
      key: 'duplicate',
      label: t('agents.duplicate'),
      icon: <Copy />,
      run: onDuplicate,
    },
    {
      key: 'tags',
      label: t('agents.editTags'),
      icon: <Tag />,
      run: onEditTags,
    },
    {
      key: 'export',
      label: t('agents.exportJson'),
      icon: <Download />,
      run: onExport,
    },
  ]
  const actions = all.filter((action) => action.run)
  return (
    <div className="relative flex">
      <div className="agent-quick">
        {actions
          .filter((action) => action.quick)
          .map(({ key, label, icon, run }) => (
            <Tooltip key={key} content={label} asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('agents.actionOn', {
                  action: label,
                  name: title,
                })}
                onClick={() => run?.(flow)}
              >
                {icon}
              </Button>
            </Tooltip>
          ))}
      </div>
      <ActionMenu>
        <ActionMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('agents.actionsFor', { name: title })}
          >
            <MoreHorizontal className="size-icon-sm" aria-hidden="true" />
          </Button>
        </ActionMenuTrigger>
        <ActionMenuContent align="end" className="[&_svg]:size-icon-sm">
          {actions.map(({ key, label, icon, run }) => (
            <ActionMenuItem key={key} onSelect={() => run?.(flow)}>
              {icon}
              {label}
            </ActionMenuItem>
          ))}
          {onDelete ? (
            <>
              <ActionMenuSeparator />
              <ActionMenuItem danger onSelect={() => onDelete(flow)}>
                <Trash2 aria-hidden="true" />
                {t('common.delete')}
              </ActionMenuItem>
            </>
          ) : null}
        </ActionMenuContent>
      </ActionMenu>
    </div>
  )
}
