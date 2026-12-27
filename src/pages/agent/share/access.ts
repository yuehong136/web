import {
  parseWidgetSettings,
  normalizeWidgetSettings,
  widgetColorParams,
  widgetTextParams,
  type WidgetSettings,
} from './widget-settings'

const DATA_PREFIX = 'data_'

/**
 * Where the agent stands in the host's page: in a box of it (`fullscreen`, the
 * name saved settings have for it), over all of it, or behind a button.
 */
export type AgentEmbedType = 'fullscreen' | 'page' | 'widget'
export type AgentWidgetMode = 'master' | 'window'

export interface AgentShareAccess {
  agentId: string
  betaToken: string
  from: string
  release: boolean
  locale?: string
  theme?: string
  visibleAvatar: boolean
  userId?: string
  embedType: AgentEmbedType
  mode?: AgentWidgetMode
  streaming: boolean
  widgetSettings: WidgetSettings
  data: Record<string, string>
}

export interface BuildAgentShareUrlOptions {
  agentId: string
  betaToken: string
  release?: boolean
  origin?: string
  userId?: string
  locale?: string
  theme?: string
  visibleAvatar?: boolean
  mode?: AgentWidgetMode
  streaming?: boolean
  widgetSettings?: Partial<WidgetSettings>
}

export interface BuildAgentEmbedCodeOptions extends BuildAgentShareUrlOptions {
  embedType: AgentEmbedType
  frameTitle?: string
  launcherTitle?: string
}

export function parseAgentShareAccess(
  searchParams: URLSearchParams,
): AgentShareAccess {
  const data = Object.fromEntries(
    Array.from(searchParams.entries())
      .filter(([key]) => key.startsWith(DATA_PREFIX))
      .map(([key, value]) => [key.replace(DATA_PREFIX, ''), value]),
  )

  const visibleAvatarParam = searchParams.get('visible_avatar')
  const mode = searchParams.get('mode')

  return {
    agentId: searchParams.get('shared_id') || '',
    betaToken: searchParams.get('auth') || '',
    from: searchParams.get('from') || 'agent',
    release: ['true', '1'].includes(
      (searchParams.get('release') || '').toLowerCase(),
    ),
    locale: searchParams.get('locale') || undefined,
    theme: searchParams.get('theme') || undefined,
    visibleAvatar: visibleAvatarParam ? visibleAvatarParam !== '0' : true,
    userId: searchParams.get('userId') || undefined,
    embedType: mode ? 'widget' : 'fullscreen',
    mode: mode === 'master' || mode === 'window' ? mode : undefined,
    streaming: searchParams.get('streaming') === 'true',
    widgetSettings: parseWidgetSettings(searchParams),
    data,
  }
}

function appendCommonShareParams(
  params: URLSearchParams,
  {
    agentId,
    betaToken,
    release,
    userId,
    locale,
    visibleAvatar,
  }: BuildAgentShareUrlOptions,
) {
  params.set('shared_id', agentId)
  params.set('from', 'agent')
  params.set('auth', betaToken)

  if (release) {
    params.set('release', 'true')
  }

  if (userId) {
    params.set('userId', userId)
  }

  if (locale) {
    params.set('locale', locale)
  }

  if (visibleAvatar !== undefined) {
    params.set('visible_avatar', visibleAvatar ? '1' : '0')
  }
}

export function buildAgentSharePath(options: BuildAgentShareUrlOptions) {
  const params = new URLSearchParams()
  appendCommonShareParams(params, options)

  if (options.theme) {
    params.set('theme', options.theme)
  }

  return `/agent/share?${params.toString()}`
}

export function buildAgentWidgetSharePath(options: BuildAgentShareUrlOptions) {
  const params = new URLSearchParams()
  appendCommonShareParams(params, options)
  params.set('mode', options.mode || 'master')
  params.set('streaming', options.streaming ? 'true' : 'false')
  if (options.theme) params.set('theme', options.theme)
  if (options.widgetSettings) {
    const settings = normalizeWidgetSettings(options.widgetSettings)
    params.set('muted', String(settings.muteWidget))
    if (settings.startOpen) params.set('start_open', 'true')
    for (const [key, param] of Object.entries({
      ...widgetTextParams,
      ...widgetColorParams,
    })) {
      const value =
        settings[
          key as keyof typeof widgetTextParams | keyof typeof widgetColorParams
        ]
      if (value) params.set(param, value)
    }
  }

  return `/chats/widget?${params.toString()}`
}

export function buildAgentFullscreenShareUrl(
  options: BuildAgentShareUrlOptions,
) {
  const origin =
    options.origin ||
    (typeof window === 'undefined' ? '' : window.location.origin)

  return `${origin}${buildAgentSharePath(options)}`
}

export function buildAgentWidgetShareUrl(options: BuildAgentShareUrlOptions) {
  const origin =
    options.origin ||
    (typeof window === 'undefined' ? '' : window.location.origin)

  return `${origin}${buildAgentWidgetSharePath(options)}`
}

// Text and URLs are interpolated only in double-quoted HTML attributes.
function attribute(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export function buildAgentEmbedCode({
  embedType,
  frameTitle = 'Cairvo',
  launcherTitle = frameTitle,
  ...options
}: BuildAgentEmbedCodeOptions) {
  if (embedType === 'widget') {
    const widgetUrl = buildAgentWidgetShareUrl({
      ...options,
      mode: 'master',
    })

    // Bind the host to its own launcher and derive the window address from
    // that same URL. An event payload never decides what the host embeds.
    return `<iframe
  src="${attribute(widgetUrl)}"
  title="${attribute(launcherTitle)}"
  data-window-title="${attribute(frameTitle)}"
  style="position:fixed;bottom:0;right:0;width:100px;height:100px;border:none;color-scheme:normal;background:transparent;z-index:9999"
  frameborder="0"
  allow="microphone;camera"
></iframe>
<script>
((launcher) => {
  if(!(launcher instanceof HTMLIFrameElement))return;
  const url=new URL(launcher.src);
  url.searchParams.set('mode','window');
  let panel;
  window.addEventListener('message',e=>{
    if(e.origin!==url.origin||!e.data||!launcher.isConnected)return;
    if(e.source===launcher.contentWindow){
      if(e.data.type==='CREATE_CHAT_WINDOW'&&!panel){
        panel=document.createElement('iframe');
        panel.id='chat-win';
        panel.src=url.href;
        panel.title=launcher.dataset.windowTitle;
        panel.style.cssText='position:fixed;bottom:104px;right:clamp(8px,100vw - 388px,24px);width:380px;max-width:calc(100vw - 16px);height:500px;max-height:calc(100vh - 112px);max-height:calc(100dvh - 112px);border:none;color-scheme:normal;background:transparent;z-index:9998;display:none';
        panel.frameBorder='0';panel.allow='microphone;camera';
        document.body.appendChild(panel);
      }else if(e.data.type==='TOGGLE_CHAT'&&panel&&typeof e.data.isOpen==='boolean'){
        panel.style.display=e.data.isOpen?'block':'none';
      }
    }else if(panel&&e.source===panel.contentWindow&&e.data.type==='SCROLL_PASSTHROUGH'&&Number.isFinite(e.data.deltaY)){
      window.scrollBy(0,e.data.deltaY);
    }
  });
})(document.currentScript.previousElementSibling);
</script>`
  }

  const shareUrl = buildAgentFullscreenShareUrl(options)
  const style =
    embedType === 'page'
      ? 'position:fixed;inset:0;width:100%;height:100%;border:none'
      : 'width:100%;height:100%;min-height:600px;min-height:min(600px,100dvh)'

  return `<iframe
  src="${attribute(shareUrl)}"
  title="${attribute(frameTitle)}"
  style="${style}"
  frameborder="0"
></iframe>`
}

export function buildAgentShareUrl(options: BuildAgentShareUrlOptions) {
  return buildAgentFullscreenShareUrl(options)
}
