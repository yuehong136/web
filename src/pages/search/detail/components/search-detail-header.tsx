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
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { StatusDot } from '@/components/studio/collection-identity'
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
  const [confirmClear, setConfirmClear] = useState(false)
  const mindmapLabel = canOpenMindmap
    ? mindmapOpen
      ? t('searchPage.workspace.closeMindmap')
      : t('searchPage.workspace.openMindmap')
    : t('searchPage.workspace.noMindmap')
  const settingsLabel = settingsOpen
    ? t('searchPage.workspace.closeSettings')
    : t('searchPage.workspace.openSettings')

  return (
    <header className="@container shrink-0 border-b border-line-subtle bg-surface px-space-base py-space-sm">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex min-w-0 flex-1 items-center gap-space-sm">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onBack}
            title={t('searchPage.workspace.back')}
            aria-label={t('searchPage.workspace.back')}
          >
            <ArrowLeft className="size-icon-sm" aria-hidden="true" />
          </Button>
          <div className="hidden @md:block">
            <EntityAvatar
              name={appName}
              src={avatar}
              seed={appId}
              badge="search"
              size="lg"
            />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-fg">
              {appName}
            </h2>
            <p className="hidden min-w-0 items-center gap-space-sm text-xs text-fg-subtle @md:flex">
              {!hasTurns && (
                <>
                  <StatusDot
                    tone={SEARCH_PHASE_TONE[phase]}
                    label={phaseLabel}
                    className="shrink-0"
                  />
                  <span aria-hidden="true">·</span>
                </>
              )}
              {kbCount > 0 ? (
                <span className="inline-flex shrink-0 items-center gap-space-xs">
                  <Database className="size-icon-xs" aria-hidden="true" />
                  {t('searchPage.card.knowledgeBases', { count: kbCount })}
                </span>
              ) : (
                <StatusDot
                  tone="warning"
                  label={t('searchPage.card.noKnowledge')}
                />
              )}
              {description ? (
                <span
                  className="hidden max-w-[28rem] min-w-0 truncate md:inline"
                  title={description}
                >
                  {description}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-space-2xs">
          {hasTurns ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setConfirmClear(true)}
              title={t('searchPage.workspace.clear')}
              aria-label={t('searchPage.workspace.clear')}
            >
              <RotateCcw className="size-icon-sm" aria-hidden="true" />
            </Button>
          ) : null}
          {hasTurns && canOpenMindmap ? (
            <Button
              variant={mindmapOpen ? 'outline' : 'ghost'}
              size="icon-sm"
              onClick={onToggleMindmap}
              disabled={!canOpenMindmap}
              title={mindmapLabel}
              aria-label={mindmapLabel}
            >
              <BrainCircuit className="size-icon-sm" aria-hidden="true" />
            </Button>
          ) : null}
          {onShare && (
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
          )}
          {hasTurns ? (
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
          ) : null}
          {hasTurns && !canExport ? (
            <span id={exportDisabledReasonId} className="sr-only">
              {exportDisabledReason}
            </span>
          ) : null}
          <Button
            variant={settingsOpen ? 'outline' : 'ghost'}
            size="icon-sm"
            onClick={onToggleSettings}
            title={settingsLabel}
            aria-label={settingsLabel}
          >
            <Settings className="size-icon-sm" aria-hidden="true" />
          </Button>
        </div>
      </div>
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
        />
      )}
    </header>
  )
}

export default memo(SearchDetailHeader)
