import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  History,
  Pencil,
  Link2,
  Activity,
  X,
  Plus,
  ChevronDown,
} from 'lucide-react'
import { WorkspacePageTemplate } from '@/components/page-templates'
import { WorkbenchBar } from '@/components/layout/workbench-header'
import { PhoneRow } from '@/components/patterns/phone-row'
import { TitleCrumbs } from '@/components/patterns/title-crumbs'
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
import { useIsPhone } from '@/hooks/use-media-query'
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
  const phone = useIsPhone()
  const [historyVisible, setHistoryVisible] = useState(true)
  const [detailsOpen, setDetailsOpen] = useState(false)
  // On phones the details open from a menu that is gone when they close.
  const [detailsOpener, setDetailsOpener] = useState<HTMLElement | null>(null)
  const statusLabel =
    status === AgentRuntimeStatus.IDLE
      ? null
      : t(
          status === AgentRuntimeStatus.STOPPED
            ? 'agent.explore.outputDisconnected'
            : RUNTIME_STATUS_LABEL[status],
        )
  const copyLink = () =>
    void copyToClipboardWithFeedback(
      window.location.href,
      t('agent.explore.linkCopied'),
      t('agent.explore.copyFailed'),
    )
  const newChat = (
    <Button
      variant="ghost"
      size={phone ? 'icon' : 'icon-sm'}
      className={phone ? 'size-11' : undefined}
      onClick={onCreateSession}
      aria-label={t('agent.explore.newChat')}
      title={t('agent.explore.newChat')}
    >
      <Plus className="size-icon-sm" />
    </Button>
  )

  const phoneBar = (
    <>
      <Sheet open={historyOpen} onOpenChange={onHistoryOpenChange}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="-ml-space-sm size-11"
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
      <PhoneRow
        title={agentName}
        context={sessionName}
        status={statusLabel}
        actions={[
          {
            key: 'new',
            label: t('agent.explore.newChat'),
            primary: true,
            control: (
              <>
                {runsEntry}
                {newChat}
              </>
            ),
          },
          Boolean(sessionId) && {
            key: 'link',
            label: t('agent.explore.copyLink'),
            icon: <Link2 aria-hidden="true" />,
            onSelect: copyLink,
          },
          {
            key: 'details',
            label: t('agent.explore.details'),
            icon: <Activity aria-hidden="true" />,
            onSelect: (opener) => {
              setDetailsOpener(opener)
              setDetailsOpen(true)
            },
          },
          {
            key: 'edit',
            label: t('agent.explore.editAgent'),
            icon: <Pencil aria-hidden="true" />,
            to: editorPath,
          },
        ]}
      />
    </>
  )

  const wideBar = (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        className="aria-expanded:bg-fill-muted aria-expanded:text-fg"
        aria-label={t(
          historyVisible
            ? 'agent.explore.hideHistory'
            : 'agent.explore.showHistory',
        )}
        title={t(
          historyVisible
            ? 'agent.explore.hideHistory'
            : 'agent.explore.showHistory',
        )}
        aria-expanded={historyVisible}
        aria-controls="explore-history"
        onClick={() => setHistoryVisible((value) => !value)}
      >
        <History className="size-icon-sm" />
      </Button>
      {historyVisible ? null : newChat}
      <EntityAvatar
        name={agentName}
        src={avatar}
        seed={avatarSeed}
        badge="agent"
      />
      <div className="flex min-w-0 flex-1 items-center gap-space-sm">
        {/* The name needs the room more in a narrow bar. */}
        <div className="hidden shrink-0 @5xl:flex">
          <TitleCrumbs
            crumbs={[{ label: t('layout.pageTitles.agents'), to: '/agents' }]}
          />
        </div>
        <h1 className="min-w-0 truncate text-base font-semibold tracking-tight text-fg">
          {agentName}
        </h1>
        {sessionName ? (
          <p
            className="min-w-0 shrink-2 truncate text-sm text-fg-muted"
            title={sessionName}
          >
            {sessionName}
          </p>
        ) : null}
      </div>
      {statusLabel ? (
        <Badge
          {...badgeLook(
            status === AgentRuntimeStatus.ERROR ? 'destructive' : 'outline',
          )}
          aria-live="polite"
        >
          {statusLabel}
        </Badge>
      ) : null}
      {runsEntry}
      {runMode ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t('agent.runtime.mode.label')}
              className="gap-space-xs text-xs text-fg-muted"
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
          title={t('agent.explore.copyLink')}
          onClick={copyLink}
        >
          <Link2 className="size-icon-sm" />
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('agent.explore.details')}
        aria-haspopup="dialog"
        aria-expanded={detailsOpen}
        onClick={(event) => {
          setDetailsOpener(event.currentTarget)
          setDetailsOpen(true)
        }}
      >
        <Activity className="size-icon-sm" />
        <span className="hidden @5xl:inline">{t('agent.explore.details')}</span>
      </Button>
      <Button
        asChild
        variant="ghost"
        size="icon-sm"
        aria-label={t('agent.explore.editAgent')}
        title={t('agent.explore.editAgent')}
      >
        <Link to={editorPath}>
          <Pencil className="size-icon-sm" />
        </Link>
      </Button>
    </>
  )

  return (
    <WorkspacePageTemplate
      className="h-full overflow-hidden bg-surface"
      header={
        <WorkbenchBar
          className={phone ? 'gap-space-xs' : '@container gap-space-sm'}
        >
          {phone ? phoneBar : wideBar}
        </WorkbenchBar>
      }
    >
      <div className="flex h-full min-h-0 overflow-hidden">
        {historyVisible ? (
          <section
            id="explore-history"
            aria-label={t('agent.explore.history')}
            className="hidden w-64 shrink-0 border-r border-line-subtle bg-canvas md:block"
          >
            {history}
          </section>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      </div>
      <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
        <SheetContent
          showCloseButton={false}
          finalFocus={() => detailsOpener ?? true}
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
    </WorkspacePageTemplate>
  )
}
