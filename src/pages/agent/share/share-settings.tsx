import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { toast } from '@/lib/toast'
import { getCurrentLanguage } from '@/locales/i18n'
import { buildAgentFullscreenShareUrl } from './access'
import { DeveloperDetails } from './developer-details'
import { EmbedSection } from './embed-section'
import { ShareLinkSection } from './share-link-section'
import { normalizeWidgetSettings, type WidgetSettings } from './widget-settings'

export interface ShareSettingsProps {
  agentId: string
  title: string
  avatar?: string
  /** The public half of an access token; empty without one. */
  betaToken: string
  tokenName?: string
  onRefreshToken: () => unknown
  /** The canvas is what was last published. */
  released?: boolean
  lastPublishedAt?: number
  onOpenPublish?: () => void
  initialWidgetSettings?: unknown
  /** `edits`: those of the `settings` that were changed here. */
  onSaveWidgetSettings?: (
    settings: WidgetSettings,
    edits: Partial<WidgetSettings>,
  ) => Promise<void>
  savingWidgetSettings?: boolean
}

/** With a token: the link, the ways to embed it, and what they look like. */
export function ShareSettings({
  agentId,
  title,
  avatar,
  betaToken,
  tokenName,
  onRefreshToken,
  released = false,
  lastPublishedAt,
  onOpenPublish,
  initialWidgetSettings,
  onSaveWidgetSettings,
  savingWidgetSettings,
}: ShareSettingsProps) {
  const { t } = useTranslation()
  const saved = useMemo(
    () =>
      normalizeWidgetSettings({
        published: released || Boolean(lastPublishedAt),
        locale: getCurrentLanguage(),
        ...(initialWidgetSettings && typeof initialWidgetSettings === 'object'
          ? initialWidgetSettings
          : {}),
      }),
    [released, lastPublishedAt, initialWidgetSettings],
  )
  // Only what was changed here is kept. The editor opens with the copy it has,
  // and the rest follows once the server has answered: all is saved at once.
  const [edits, setEdits] = useState<Partial<WidgetSettings>>({})
  const [known, setKnown] = useState(saved)
  // What the server has is no change any more. While a save is under way that
  // cannot be told: an option may have been changed back since.
  if (known !== saved && !savingWidgetSettings) {
    setKnown(saved)
    setEdits(
      Object.fromEntries(
        Object.entries(edits).filter(
          ([key, value]) => value !== saved[key as keyof WidgetSettings],
        ),
      ),
    )
  }
  const settings = useMemo(() => ({ ...saved, ...edits }), [saved, edits])
  const change = (changed: Partial<WidgetSettings>) =>
    setEdits((current) => ({ ...current, ...changed }))
  const access = useMemo(
    () => ({
      agentId,
      betaToken,
      release: settings.published,
      visibleAvatar: settings.visibleAvatar,
      locale: settings.locale,
      theme: settings.theme,
      userId: settings.userId.trim() || undefined,
      streaming: settings.enableStreaming,
      widgetSettings: settings,
    }),
    [agentId, betaToken, settings],
  )

  const save = async () => {
    try {
      await onSaveWidgetSettings?.(normalizeWidgetSettings(settings), edits)
      toast.success(t('agent.shareEmbed.settingsSaved'))
    } catch {
      toast.error(t('agent.shareEmbed.settingsSaveFailed'))
    }
  }

  return (
    <>
      <DialogBody className="space-y-space-xl pt-space-2xs pb-space-xl">
        <ShareLinkSection
          url={buildAgentFullscreenShareUrl(access)}
          tokenName={tokenName}
          published={settings.published}
          onPublishedChange={(published) => change({ published })}
          released={released}
          lastPublishedAt={lastPublishedAt}
          onOpenPublish={onOpenPublish}
        />
        <EmbedSection
          title={title}
          avatar={avatar}
          access={access}
          settings={settings}
          onChange={change}
        />
        <DeveloperDetails
          agentId={agentId}
          userId={settings.userId}
          onUserIdChange={(userId) => change({ userId })}
          onRefreshToken={onRefreshToken}
        />
      </DialogBody>
      {onSaveWidgetSettings && (
        <DialogFooter className="justify-between max-sm:flex-col max-sm:items-stretch">
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('agent.shareEmbed.saveHint')}
          </p>
          <Button
            variant="outline"
            className="shrink-0"
            loading={savingWidgetSettings}
            onClick={() => void save()}
          >
            {t('agent.shareEmbed.saveSettings')}
          </Button>
        </DialogFooter>
      )}
    </>
  )
}
