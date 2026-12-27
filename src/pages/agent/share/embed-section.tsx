import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { AppWindow, Expand, ExternalLink, MessageCircle } from 'lucide-react'
import { TypeCards } from '@/components/patterns/type-cards'
import { Button } from '@/components/ui/button'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { supportedLocales } from '@/locales/i18n'
import {
  buildAgentEmbedCode,
  buildAgentFullscreenShareUrl,
  buildAgentWidgetShareUrl,
  type BuildAgentShareUrlOptions,
} from './access'
import { EmbedCode } from './embed-code'
import { EmbedPreview } from './embed-preview'
import { ShareSettingSwitch } from './share-setting-switch'
import { WidgetCustomization } from './widget-customization'
import {
  chooseWidgetTheme,
  widgetSurfaceOf,
  widgetSurfaces,
  type WidgetSettings,
} from './widget-settings'

/** The ways into a website: chosen, tried out, adjusted and copied. */
export function EmbedSection({
  title,
  avatar,
  access,
  settings,
  onChange,
}: {
  title: string
  avatar?: string
  access: BuildAgentShareUrlOptions
  settings: WidgetSettings
  onChange: (changed: Partial<WidgetSettings>) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const { embedType, locale, theme } = settings
  const widget = embedType === 'widget'
  const surface = widgetSurfaceOf(settings)
  const code = buildAgentEmbedCode({
    ...access,
    embedType,
    frameTitle: t('agent.share.agentShare', { lng: locale }),
    launcherTitle: t('agent.share.openWidget', { lng: locale }),
  })

  return (
    <section aria-labelledby={`${id}-title`} className="share-section">
      <div>
        <h3 id={`${id}-title`}>{t('agent.shareEmbed.embed')}</h3>
        <p className="share-hint">{t('agent.shareEmbed.embedHint')}</p>
      </div>
      <TypeCards
        label={t('agent.shareEmbed.embedType')}
        className="share-types"
        value={embedType}
        onChange={(next) => onChange({ embedType: next })}
        cards={[
          {
            value: 'fullscreen',
            label: t('agent.shareEmbed.inPage'),
            description: t('agent.shareEmbed.inPageDescription'),
            icon: <AppWindow />,
            tone: 'bg-avatar-7-bg text-avatar-7-fg',
          },
          {
            value: 'widget',
            label: t('agent.shareEmbed.widget'),
            description: t('agent.shareEmbed.widgetDescription'),
            icon: <MessageCircle />,
            tone: 'bg-avatar-5-bg text-avatar-5-fg',
          },
          {
            value: 'page',
            label: t('agent.shareEmbed.wholePage'),
            description: t('agent.shareEmbed.wholePageDescription'),
            icon: <Expand />,
            tone: 'bg-avatar-3-bg text-avatar-3-fg',
          },
        ]}
      />
      <div className="share-embed">
        <div className="min-w-0 space-y-space-sm">
          <EmbedPreview
            agentId={access.agentId}
            title={title}
            avatar={avatar}
            settings={settings}
          />
          <div className="share-option">
            <p className="share-hint">
              {t(
                !widget
                  ? 'agent.shareEmbed.previewHint'
                  : settings.startOpen
                    ? 'agent.shareEmbed.previewHintStartsOpen'
                    : 'agent.shareEmbed.previewHintWidget',
              )}
            </p>
            <Button asChild size="sm" variant="ghost" className="shrink-0">
              <a
                href={
                  widget
                    ? buildAgentWidgetShareUrl({ ...access, mode: 'master' })
                    : buildAgentFullscreenShareUrl(access)
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink aria-hidden />
                {t('agent.shareEmbed.tryIt')}
              </a>
            </Button>
          </div>
        </div>
        <div className="share-options">
          <div className="share-option">
            <span id={`${id}-theme`}>{t('agent.shareEmbed.theme')}</span>
            <SegmentedControl
              size="sm"
              aria-labelledby={`${id}-theme`}
              value={theme}
              onValueChange={(next) =>
                onChange(chooseWidgetTheme(settings, next))
              }
              options={[
                { value: 'light', label: t('agent.shareEmbed.light') },
                { value: 'dark', label: t('agent.shareEmbed.dark') },
              ]}
            />
          </div>
          {widget && theme === 'dark' && surface && (
            <ShareSettingSwitch
              id="agent-widget-dark-surface"
              label={t('agent.shareEmbed.darkSurface')}
              checked={surface === 'dark'}
              onCheckedChange={(dark) =>
                onChange(widgetSurfaces[dark ? 'dark' : 'light'])
              }
            />
          )}
          <div className="share-option">
            <span id={`${id}-language`}>{t('agent.shareEmbed.language')}</span>
            <Select
              value={locale}
              onValueChange={(next) => onChange({ locale: next })}
            >
              <SelectTrigger
                aria-labelledby={`${id}-language`}
                className="h-8 w-auto min-w-32"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {supportedLocales.map((item) => (
                  <SelectItem key={item.code} value={item.code}>
                    {item.nativeLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <ShareSettingSwitch
            id="agent-share-avatar"
            label={t('agent.shareEmbed.showAvatar')}
            checked={settings.visibleAvatar}
            onCheckedChange={(visibleAvatar) => onChange({ visibleAvatar })}
          />
          {widget && (
            <>
              <ShareSettingSwitch
                id="agent-widget-start-open"
                label={t('agent.shareEmbed.startOpen')}
                checked={settings.startOpen}
                onCheckedChange={(startOpen) => onChange({ startOpen })}
              />
              <ShareSettingSwitch
                id="agent-share-streaming"
                label={t('agent.shareEmbed.streaming')}
                description={t('agent.shareEmbed.streamingDescription')}
                checked={settings.enableStreaming}
                onCheckedChange={(enableStreaming) =>
                  onChange({ enableStreaming })
                }
              />
              <CollapsibleSection
                title={t('agent.shareEmbed.customization')}
                className="share-more"
              >
                <WidgetCustomization settings={settings} onChange={onChange} />
              </CollapsibleSection>
            </>
          )}
        </div>
      </div>
      <EmbedCode
        code={code}
        hint={t(`agent.shareEmbed.codeHint.${embedType}`)}
      />
    </section>
  )
}
