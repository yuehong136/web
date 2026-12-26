import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  History,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Link2,
  Activity,
  X,
  Plus,
  ChevronDown,
} from 'lucide-react'
import { WorkspacePageTemplate } from '@/components/page-templates'
import { PageToolbar } from '@/components/patterns'
import { Button } from '@/components/ui/button'
import { Badge, badgeLook } from '@/components/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { AgentRuntimeStatus } from '../../features/runtime-workbench/types'
import { RUNTIME_STATUS_LABEL } from '../../components/runtime-status'
import { EntityAvatar } from '@/components/patterns/entity-avatar'

interface ExploreWorkspaceProps {
  agentName: string
  agentDescription?: string
  avatar?: string
  /** Stable tone key for the monogram (the canvas id). */
  avatarSeed?: string
  editorPath: string
  runsEntry?: ReactNode
  onCreateSession: () => void
  sessionId: string
  sessionName?: string
  status: AgentRuntimeStatus
  historyOpen: boolean
  onHistoryOpenChange: (open: boolean) => void
  history: ReactNode
  runMode?: ReactNode
  runModeLabel?: string
  details: ReactNode
  children: ReactNode
}

export function ExploreWorkspace({
  agentName,
  avatar,
  avatarSeed,
  editorPath,
  runsEntry,
  onCreateSession,
  sessionId,
  sessionName,
  status,
  historyOpen,
  onHistoryOpenChange,
  history,
  runMode,
  runModeLabel,
  details,
  children,
}: ExploreWorkspaceProps) {
  const { t } = useTranslation()
  const [historyVisible, setHistoryVisible] = useState(true)
  return (
    <WorkspacePageTemplate
      className="h-full overflow-hidden bg-surface"
      header={
        <PageToolbar
          className="min-h-16 border-line-subtle bg-surface px-space-base md:px-space-md"
          left={
            <div className="flex min-w-0 items-center gap-space-sm">
              <Button
                variant="ghost"
                size="icon-sm"
                className="hidden md:inline-flex"
                aria-label={t(
                  historyVisible
                    ? 'agent.explore.hideHistory'
                    : 'agent.explore.showHistory',
                )}
                aria-expanded={historyVisible}
                aria-controls="explore-history"
                onClick={() => setHistoryVisible((value) => !value)}
              >
                {historyVisible ? (
                  <PanelLeftClose className="size-icon-md" />
                ) : (
                  <PanelLeftOpen className="size-icon-md" />
                )}
              </Button>
              <Sheet open={historyOpen} onOpenChange={onHistoryOpenChange}>
                <SheetTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="md:hidden"
                    aria-label={t('agent.explore.showHistory')}
                  >
                    <History className="size-icon-md" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  showCloseButton={false}
                  className="flex w-full max-w-sm flex-col gap-space-sm bg-canvas p-space-base motion-reduce:animate-none motion-reduce:transition-none"
                >
                  <SheetHeader className="flex-row items-center justify-between space-y-0 text-left">
                    <SheetTitle>{t('agent.explore.history')}</SheetTitle>
                    <SheetClose asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('common.close')}
                      >
                        <X className="size-icon-sm" />
                      </Button>
                    </SheetClose>
                  </SheetHeader>
                  <SheetDescription className="sr-only">
                    {t('agent.explore.historyDescription')}
                  </SheetDescription>
                  <div className="min-h-0 flex-1">{history}</div>
                </SheetContent>
              </Sheet>
              <EntityAvatar
                name={agentName}
                src={avatar}
                seed={avatarSeed}
                badge="agent"
              />
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-fg">
                  {agentName}
                </h1>
                {sessionName ? (
                  <p
                    className="max-w-xs truncate text-xs text-fg-muted"
                    title={sessionName}
                  >
                    {sessionName}
                  </p>
                ) : null}
              </div>
            </div>
          }
          right={
            <>
              {status !== AgentRuntimeStatus.IDLE ? (
                <Badge
                  className="hidden sm:inline-flex"
                  {...badgeLook(
                    status === AgentRuntimeStatus.ERROR
                      ? 'destructive'
                      : 'outline',
                  )}
                  aria-live="polite"
                >
                  {t(
                    status === AgentRuntimeStatus.STOPPED
                      ? 'agent.explore.outputDisconnected'
                      : RUNTIME_STATUS_LABEL[status],
                  )}
                </Badge>
              ) : null}
              <Button
                variant="ghost"
                size="icon-sm"
                className={historyVisible ? 'md:hidden' : ''}
                onClick={onCreateSession}
                aria-label={t('agent.explore.newChat')}
              >
                <Plus className="size-icon-sm" />
              </Button>
              {runsEntry}
              {runMode ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('agent.runtime.mode.label')}
                      className="hidden gap-space-xs text-xs text-fg-muted sm:inline-flex"
                    >
                      {runModeLabel}
                      <ChevronDown className="size-icon-sm" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    aria-label={t('agent.runtime.mode.label')}
                    collisionPadding={8}
                    align="end"
                    className="border-line bg-surface p-space-base motion-reduce:animate-none"
                  >
                    {runMode}
                  </PopoverContent>
                </Popover>
              ) : null}
              {sessionId ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('agent.explore.copyLink')}
                  onClick={() => {
                    void copyToClipboardWithFeedback(
                      window.location.href,
                      t('agent.explore.linkCopied'),
                      t('agent.explore.copyFailed'),
                    )
                  }}
                >
                  <Link2 className="size-icon-sm" />
                </Button>
              ) : null}
              <Sheet>
                <SheetTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t('agent.explore.details')}
                  >
                    <Activity className="size-icon-sm" />
                    <span className="hidden lg:inline">
                      {t('agent.explore.details')}
                    </span>
                  </Button>
                </SheetTrigger>
                <SheetContent
                  showCloseButton={false}
                  className="flex w-full max-w-lg flex-col gap-space-md overflow-hidden bg-surface p-space-lg motion-reduce:animate-none motion-reduce:transition-none sm:max-w-lg"
                >
                  <SheetHeader className="flex-row items-center justify-between space-y-0 text-left">
                    <SheetTitle>{t('agent.explore.details')}</SheetTitle>
                    <SheetClose asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('common.close')}
                      >
                        <X className="size-icon-sm" />
                      </Button>
                    </SheetClose>
                  </SheetHeader>
                  <SheetDescription>
                    {t('agent.explore.detailsDescription')}
                  </SheetDescription>
                  <div className="min-h-0 flex-1 overflow-auto">
                    {runMode ? (
                      <div className="mb-space-lg border-b border-line-subtle pb-space-base">
                        {runMode}
                      </div>
                    ) : null}
                    {details}
                  </div>
                </SheetContent>
              </Sheet>
              <Button
                asChild
                variant="ghost"
                size="icon-sm"
                aria-label={t('agent.explore.editAgent')}
              >
                <Link to={editorPath}>
                  <Pencil className="size-icon-sm" />
                </Link>
              </Button>
            </>
          }
        />
      }
    >
      <div className="flex h-full min-h-0 overflow-hidden">
        {historyVisible ? (
          <aside
            id="explore-history"
            aria-label={t('agent.explore.history')}
            className="hidden w-64 shrink-0 border-r border-line-subtle bg-canvas md:block"
          >
            {history}
          </aside>
        ) : null}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </WorkspacePageTemplate>
  )
}
