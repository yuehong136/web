import { memo, useId, useState, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  BrainCircuit,
  Database,
  Download,
  RotateCcw,
  Settings,
  Share2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { WorkbenchBar } from '@/components/layout/workbench-header'
import {
  HeaderActionRow,
  type HeaderAction,
} from '@/components/patterns/header-action-row'
import { PhoneRow } from '@/components/patterns/phone-row'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { StatusDot } from '@/components/studio/collection-identity'
import { useIsPhone } from '@/hooks/use-media-query'
import { SearchExecutionPhase } from '@/types/search'
import { SEARCH_PHASE_TONE } from './search-phase-tone'

// Only the owner's button can request the share UI. This loads code only.
// An explicit click still opens the dialog, and issuing a link is a separate action.
function prepareShareDialog() {
  void import('../../share/search-share-dialog').catch(() => undefined)
}

interface SearchDetailHeaderProps {
  appName: string
  /** Search app id: keeps the avatar tone the same as on the list. */
  appId?: string
  avatar?: string | null
  description?: string
  kbCount: number
  phase?: SearchExecutionPhase
  phaseLabel: string
  hasTurns: boolean
  canOpenMindmap: boolean
  mindmapOpen: boolean
  settingsOpen: boolean
  canExport: boolean
  exportLabel: string
  exportDisabledReason: string
  onBack: () => void
  onClear: () => void
  onToggleMindmap: () => void
  onShare?: (trigger: HTMLButtonElement) => void
  loadingShare?: boolean
  onExport: () => void
  /** The reader is about to export: a good moment to load what it needs. */
  onExportIntent?: () => void
  onToggleSettings: () => void
}

const SearchDetailHeader: FC<SearchDetailHeaderProps> = ({
  appName,
  appId,
  avatar,
  description,
  kbCount,
  phase = SearchExecutionPhase.IDLE,
  phaseLabel,
  hasTurns,
  canOpenMindmap,
  mindmapOpen,
  settingsOpen,
  canExport,
  exportLabel,
  exportDisabledReason,
  onBack,
  onClear,
  onToggleMindmap,
  onShare,
  loadingShare,
  onExport,
  onExportIntent,
  onToggleSettings,
}) => {
  const { t } = useTranslation()
  const exportDisabledReasonId = useId()
  const phone = useIsPhone()
  const [confirmClear, setConfirmClear] = useState(false)
  const [clearOpener, setClearOpener] = useState<HTMLElement | null>(null)
  const mindmapLabel = canOpenMindmap
    ? mindmapOpen
      ? t('searchPage.workspace.closeMindmap')
      : t('searchPage.workspace.openMindmap')
    : t('searchPage.workspace.noMindmap')
  const settingsLabel = settingsOpen
    ? t('searchPage.workspace.closeSettings')
    : t('searchPage.workspace.openSettings')

  const setup =
    kbCount > 0 ? (
      <span className="inline-flex shrink-0 items-center gap-space-xs">
        <Database className="size-icon-xs" aria-hidden="true" />
        {t('searchPage.card.knowledgeBases', { count: kbCount })}
      </span>
    ) : (
      <StatusDot tone="warning" label={t('searchPage.card.noKnowledge')} />
    )
  const actions: (HeaderAction | false)[] = [
    hasTurns && {
      key: 'clear',
      label: t('searchPage.workspace.clear'),
      icon: <RotateCcw className="size-icon-sm" aria-hidden="true" />,
      variant: 'ghost',
      size: 'icon-sm',
      iconOnly: true,
      onSelect: (opener) => {
        setClearOpener(opener)
        setConfirmClear(true)
      },
    },
    hasTurns &&
      canOpenMindmap && {
        key: 'mindmap',
        label: mindmapLabel,
        icon: <BrainCircuit className="size-icon-sm" aria-hidden="true" />,
        variant: mindmapOpen ? 'outline' : 'ghost',
        size: 'icon-sm',
        iconOnly: true,
        onSelect: onToggleMindmap,
      },
    onShare !== undefined && {
      key: 'share',
      label: t('searchPage.workspace.share'),
      icon: <Share2 className="size-icon-sm" aria-hidden="true" />,
      pending: loadingShare,
      onIntent: prepareShareDialog,
      onSelect: (opener) => onShare(opener as HTMLButtonElement),
      control: (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-haspopup="dialog"
          aria-busy={loadingShare || undefined}
          onPointerEnter={prepareShareDialog}
          onFocus={prepareShareDialog}
          onClick={(event) => {
            if (!loadingShare) onShare(event.currentTarget)
          }}
          title={t('searchPage.workspace.share')}
          aria-label={t('searchPage.workspace.share')}
        >
          <Share2
            className={
              loadingShare
                ? 'size-icon-sm motion-safe:animate-pulse'
                : 'size-icon-sm'
            }
            aria-hidden="true"
          />
        </Button>
      ),
    },
    hasTurns && {
      key: 'export',
      label: exportLabel,
      icon: <Download className="size-icon-sm" aria-hidden="true" />,
      disabled: !canExport,
      hint: canExport ? undefined : exportDisabledReason,
      onIntent: onExportIntent,
      onSelect: onExport,
      control: (
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onExport}
            onPointerEnter={onExportIntent}
            onFocus={onExportIntent}
            disabled={!canExport}
            title={canExport ? exportLabel : exportDisabledReason}
            aria-label={exportLabel}
            aria-describedby={canExport ? undefined : exportDisabledReasonId}
          >
            <Download className="size-icon-sm" aria-hidden="true" />
          </Button>
          {canExport ? null : (
            <span id={exportDisabledReasonId} className="sr-only">
              {exportDisabledReason}
            </span>
          )}
        </>
      ),
    },
    {
      key: 'settings',
      label: settingsLabel,
      primary: true,
      control: (
        <Button
          variant={settingsOpen ? 'outline' : 'ghost'}
          size={phone ? 'icon' : 'icon-sm'}
          className={phone ? 'size-11' : undefined}
          onClick={onToggleSettings}
          title={settingsLabel}
          aria-label={settingsLabel}
        >
          <Settings className="size-icon-sm" aria-hidden="true" />
        </Button>
      ),
    },
  ]

  return (
    <>
      <WorkbenchBar className="gap-space-sm">
        {phone ? (
          <PhoneRow
            title={appName}
            back={{ label: t('searchPage.workspace.back'), onSelect: onBack }}
            context={setup}
            actions={actions}
          />
        ) : (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onBack}
              title={t('searchPage.workspace.back')}
              aria-label={t('searchPage.workspace.back')}
            >
              <ArrowLeft className="size-icon-sm" aria-hidden="true" />
            </Button>
            <EntityAvatar
              name={appName}
              src={avatar}
              seed={appId}
              badge="search"
            />
            <div className="flex min-w-0 flex-1 items-center gap-space-base">
              <h1 className="min-w-0 truncate text-base font-semibold tracking-tight text-fg">
                {appName}
              </h1>
              {/* The name gives way before what the app searches in does. */}
              <p className="flex shrink-0 items-center gap-space-sm text-xs text-fg-muted">
                {!hasTurns && (
                  <>
                    <StatusDot
                      tone={SEARCH_PHASE_TONE[phase]}
                      label={phaseLabel}
                    />
                    <span aria-hidden="true">·</span>
                  </>
                )}
                {setup}
              </p>
              {description ? (
                <p
                  className="hidden min-w-0 shrink-2 truncate text-xs text-fg-muted lg:block"
                  title={description}
                >
                  {description}
                </p>
              ) : null}
            </div>
            <HeaderActionRow
              actions={actions}
              className="flex shrink-0 items-center gap-space-2xs"
            />
          </>
        )}
      </WorkbenchBar>
      {hasTurns && (
        <ConfirmDialog
          open={confirmClear}
          onOpenChange={setConfirmClear}
          title={t('searchPage.workspace.clear')}
          description={t('searchPage.workspace.clearDescription')}
          confirmLabel={t('searchPage.workspace.clear')}
          variant="destructive"
          onConfirm={() => {
            setConfirmClear(false)
            onClear()
          }}
          returnFocus={clearOpener}
        />
      )}
    </>
  )
}

export default memo(SearchDetailHeader)
