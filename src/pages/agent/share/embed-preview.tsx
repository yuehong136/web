import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUp, Paperclip } from 'lucide-react'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { PageEmptyState } from '@/components/patterns/page-states'
import { AppScene } from '@/components/patterns/types'
import { Badge, badgeLook } from '@/components/ui/badge'
import { IsolatedLocaleBoundary } from '@/locales/locale-boundary'
import { BOOTSTRAP_NAMESPACES } from '@/locales/locale-registry'
import { ScopedTheme } from '@/themes'
import { BeginId } from '../constant'
import useGraphStore from '../store'
import { normalizeWidgetSettings, type WidgetSettings } from './widget-settings'
import { WidgetShell, WidgetToggleButton } from './widget-shell'
import { WidgetTheme } from './widget-theme'

const NAMESPACES = [...BOOTSTRAP_NAMESPACES, 'agent'] as const

interface PreviewProps {
  agentId: string
  title: string
  avatar?: string
  settings: WidgetSettings
}

/**
 * The agent as it would stand in a website, drawn from what the share page and
 * the widget are made of. Not an iframe of the real one: opening that starts a
 * session, and an agent in task mode would run at once.
 */
export function EmbedPreview(props: PreviewProps) {
  const { t } = useTranslation()
  const { embedType, locale } = props.settings
  return (
    <figure
      className="embed-preview"
      data-type={embedType}
      aria-label={t('agent.shareEmbed.preview')}
    >
      <div aria-hidden className="embed-preview-bar">
        <i />
        <i />
        <i />
        <span>{t('agent.shareEmbed.yourSite')}</span>
      </div>
      {/* Drawn at full size and shrunk, so that all keeps its proportions. */}
      <div className="embed-preview-page">
        {embedType !== 'page' && <SiteShape short={embedType !== 'widget'} />}
        <IsolatedLocaleBoundary locale={locale} namespaces={NAMESPACES}>
          {embedType === 'widget' ? (
            <WidgetPreview {...props} />
          ) : (
            <PagePreview {...props} />
          )}
        </IsolatedLocaleBoundary>
      </div>
    </figure>
  )
}

/** Somebody's page, as no more than its shapes. */
function SiteShape({ short }: { short: boolean }) {
  return (
    <div aria-hidden className="embed-preview-site">
      <b />
      <i />
      <i />
      {!short && (
        <>
          <div>
            <u />
            <u />
            <u />
          </div>
          <i />
          <i />
          <i />
        </>
      )}
    </div>
  )
}

function useGreeting() {
  const form = useGraphStore((state) => state.getNode(BeginId)?.data.form)
  return form?.enablePrologue ? (form.prologue as string | undefined) : ''
}

function Greeting({ title }: { title: string }) {
  const { t } = useTranslation()
  const greeting = useGreeting()
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-space-lg">
      <PageEmptyState
        scene={AppScene.WORKSPACE}
        compact
        title={title}
        description={greeting || t('agent.share.emptyDescription')}
      />
    </div>
  )
}

function Composer() {
  const { t } = useTranslation()
  return (
    <div className="embed-preview-composer">
      <p>{t('agent.share.messagePlaceholder')}</p>
      <span>
        <Paperclip />
        <b>
          <ArrowUp />
        </b>
      </span>
    </div>
  )
}

function WidgetPreview({ agentId, title, avatar, settings }: PreviewProps) {
  const { startOpen, theme, visibleAvatar } = settings
  // Open at first, for there is little to see of a button.
  const [state, setState] = useState({ startOpen, open: true })
  if (state.startOpen !== startOpen) setState({ startOpen, open: startOpen })
  return (
    <WidgetTheme theme={theme} settings={settings}>
      {state.open && (
        <div inert className="embed-preview-panel">
          <WidgetShell
            title={title}
            variant="panel"
            avatar={visibleAvatar ? { src: avatar, seed: agentId } : undefined}
            settings={normalizeWidgetSettings(settings)}
          >
            <Greeting title={title} />
            <Composer />
          </WidgetShell>
        </div>
      )}
      <div className="embed-preview-launcher">
        <WidgetToggleButton
          open={state.open}
          onToggle={() => setState({ startOpen, open: !state.open })}
        />
      </div>
    </WidgetTheme>
  )
}

function PagePreview({ agentId, title, avatar, settings }: PreviewProps) {
  const { t } = useTranslation()
  const greeting = useGreeting()
  return (
    <ScopedTheme theme={settings.theme} className="embed-preview-frame">
      <div inert className="contents">
        <header>
          {settings.visibleAvatar && (
            <EntityAvatar
              name={title}
              src={avatar}
              seed={agentId}
              badge="agent"
              size="lg"
            />
          )}
          <div>
            <p>{title}</p>
            <div>
              <Badge {...badgeLook('blue')}>
                {t('agent.share.conversation')}
              </Badge>
              <span>{greeting || t('agent.share.pageDescription')}</span>
            </div>
          </div>
        </header>
        <Greeting title={title} />
        <Composer />
      </div>
    </ScopedTheme>
  )
}
