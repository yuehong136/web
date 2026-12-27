import { act, type ComponentProps } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { systemAPI } from '@/api/system'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { useAgentDeliveryToken } from '../../hooks/use-agent-delivery-token'
import { buildAgentEmbedCode, buildAgentWidgetShareUrl } from '../access'
import { ShareEmbedDialog } from '../share-embed-dialog'
import { defaultWidgetSettings, widgetSurfaces } from '../widget-settings'

type Props = ComponentProps<typeof ShareEmbedDialog>

const view = createReactHarness()
let client: QueryClient
const props: Props = {
  open: true,
  onOpenChange: () => {},
  agentId: 'agent-1',
  title: 'Support',
  betaToken: 'token-1',
  tokenName: 'Website',
  onRefreshToken: vi.fn(),
}

const render = (ui: React.ReactNode) =>
  view.render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
const show = (changed: Partial<Props> = {}) =>
  render(<ShareEmbedDialog {...props} {...changed} />)

const dialog = () =>
  document.querySelector<HTMLElement>('[data-slot="dialog-panel"]')!
const byName = <T extends HTMLElement = HTMLElement>(
  selector: string,
  name: string,
) =>
  [...dialog().querySelectorAll<T>(selector)].find(
    (element) =>
      (element.getAttribute('aria-label') ??
        (element.getAttribute('aria-labelledby') &&
          document.getElementById(element.getAttribute('aria-labelledby')!)
            ?.textContent) ??
        element.textContent) === name,
  )
const click = (element?: HTMLElement) => act(async () => element!.click())
const link = () => byName<HTMLInputElement>('input', 'Share link')!.value
const code = () => dialog().querySelector('pre')!.textContent
const buttons = () =>
  [...dialog().querySelectorAll('button')].map(
    (button) => button.textContent || button.getAttribute('aria-label'),
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  client.clear()
  useAuthStore.setState({ user: null })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('asks for an access token with one button, and goes on with the link it opens', async () => {
  const tokens = vi.spyOn(systemAPI, 'getTokenList').mockResolvedValue([])
  const create = vi
    .spyOn(systemAPI, 'createToken')
    .mockImplementation(async (sent) => {
      const token = { token: 'private', beta: 'public', ...sent }
      tokens.mockResolvedValue([token as never])
      return token as never
    })
  function Editor() {
    const token = useAgentDeliveryToken()
    return (
      <ShareEmbedDialog
        {...props}
        betaToken={token.token}
        tokenName={token.name}
        tokenLoading={token.isPending}
        tokenError={token.isError}
      />
    )
  }
  await render(<Editor />)
  await vi.waitFor(() =>
    expect(buttons()).toEqual(['Close', 'Create access token']),
  )
  expect(dialog().querySelector('input, pre')).toBeNull()

  await click(byName('button', 'Create access token'))
  await vi.waitFor(() => expect(link()).toContain('auth=public'))
  // The service takes a name of up to 20 characters.
  expect(create).toHaveBeenCalledOnce()
  expect(create.mock.calls[0][0].name!.length).toBeLessThanOrEqual(20)
  expect(document.activeElement?.textContent).toBe('Copy link')
  expect(dialog().textContent).toContain(
    'delete the access token “Share links”',
  )
})

it('does not offer to make a token while it cannot tell whether there is one', async () => {
  const onRefreshToken = vi.fn()
  await show({ betaToken: '', tokenError: true, onRefreshToken })
  expect(buttons()).toEqual(['Close', 'Retry'])
  await click(byName('button', 'Retry'))
  expect(onRefreshToken).toHaveBeenCalledOnce()

  await show({ betaToken: '', tokenLoading: true })
  expect(buttons()).toEqual(['Close'])
  expect(dialog().querySelector('[aria-busy]')).not.toBeNull()
})

it('gives no link to somebody whose token cannot open the agent', async () => {
  useAuthStore.setState({ user: { id: 'me' } as never })
  await show({ ownerId: 'colleague' })
  expect(dialog().textContent).toContain('Only the owner can share this agent')
  expect(dialog().querySelector('input, pre')).toBeNull()
  await show({ ownerId: 'me' })
  expect(link()).toContain('auth=token-1')
})

it('says who gets in, how to end that, and keeps identifiers with the developers', async () => {
  await show({ released: true })
  const text = dialog().textContent!
  expect(text).toContain('Anyone with the link can open it')
  expect(text).toContain('delete the access token “Website”')
  expect(
    dialog().querySelector('a[href="/settings/api/keys"]')?.textContent,
  ).toContain('RAG API keys')
  const [, beforeDevelopers] = text.match(/^(.*)For developers/s)!
  expect(beforeDevelopers.replace(code()!, '')).not.toMatch(/beta|shared_id/i)
  expect(byName('input', 'Agent ID')).toBeUndefined()
  await click(byName('button', 'For developers'))
  expect(
    dialog().querySelector<HTMLInputElement>('input[id$="-agent"]')?.value,
  ).toBe('agent-1')
})

it('warns about what visitors would find, and leads to publishing', async () => {
  const onOpenPublish = vi.fn()
  await show({ onOpenPublish })
  // Never published: the canvas is the only thing there is to show.
  expect(new URL(link()).searchParams.has('release')).toBe(false)
  expect(dialog().querySelector('[role="alert"]')).toBeNull()

  await click(byName('[role="radio"]', 'Published version'))
  expect(new URL(link()).searchParams.get('release')).toBe('true')
  expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
    'has never been published',
  )
  await click(byName('button', 'Publish'))
  expect(onOpenPublish).toHaveBeenCalledOnce()
})

it('names the version visitors are left with once the canvas has moved on', async () => {
  const lastPublishedAt = Date.UTC(2025, 0, 2, 12)
  await show({ lastPublishedAt, onOpenPublish: vi.fn() })
  expect(new URL(link()).searchParams.get('release')).toBe('true')
  expect(dialog().textContent).toMatch(/Visitors use the version published .*2/)
  expect(byName('button', 'Publish')).toBeDefined()

  await view.cleanup()
  await show({ lastPublishedAt, released: true, onOpenPublish: vi.fn() })
  expect(byName('button', 'Publish')).toBeUndefined()
})

it('writes the same code for the same choices, and the preview follows them', async () => {
  const saved = { ...defaultWidgetSettings, locale: 'en-US', published: true }
  await show({ released: true, initialWidgetSettings: saved })
  const access = {
    agentId: 'agent-1',
    betaToken: 'token-1',
    release: true,
    visibleAvatar: true,
    locale: 'en-US',
    theme: 'light',
    streaming: false,
  }
  const titles = {
    frameTitle: 'Shared assistant',
    launcherTitle: 'Open chat widget',
  }
  expect(code()).toBe(
    buildAgentEmbedCode({ ...access, ...titles, embedType: 'fullscreen' }),
  )
  const preview = () => dialog().querySelector<HTMLElement>('figure')!
  expect(preview().dataset.type).toBe('fullscreen')

  const choose = (type: string) =>
    click(dialog().querySelector<HTMLElement>(`input[value="${type}"]`)!)
  await choose('widget')
  expect(code()).toBe(
    buildAgentEmbedCode({
      ...access,
      ...titles,
      embedType: 'widget',
      widgetSettings: saved,
    }),
  )
  // The link to try is the widget itself, on a page of its own.
  expect(
    [...dialog().querySelectorAll('a')].find(({ textContent }) =>
      textContent?.includes('Try in a new tab'),
    )?.href,
  ).toBe(
    buildAgentWidgetShareUrl({
      ...access,
      mode: 'master',
      widgetSettings: saved,
    }),
  )

  const panel = () => preview().querySelector('.embed-preview-panel')
  const startOpen = dialog().querySelector<HTMLElement>(
    '#agent-widget-start-open',
  )!
  await click(startOpen)
  expect(code()).toContain('start_open=true')
  expect(panel()).not.toBeNull()
  await click(startOpen)
  expect(code()).not.toContain('start_open')
  expect(panel()).toBeNull()
  await click(preview().querySelector<HTMLElement>('button')!)
  expect(panel()).not.toBeNull()

  // The theme changes nothing but itself. Dark colors are a choice of their own.
  await click(byName('[role="radio"]', 'Dark'))
  const dark = {
    ...access,
    ...titles,
    theme: 'dark',
    embedType: 'widget',
    widgetSettings: { ...saved, theme: 'dark' },
  } as const
  expect(code()).toBe(buildAgentEmbedCode(dark))
  await click(byName('[role="switch"]', 'Dark chat background'))
  expect(code()).toBe(
    buildAgentEmbedCode({
      ...dark,
      widgetSettings: { ...dark.widgetSettings, ...widgetSurfaces.dark },
    }),
  )
  await click(byName('[role="radio"]', 'Light'))
  expect(code()).toBe(
    buildAgentEmbedCode({
      ...access,
      ...titles,
      embedType: 'widget',
      widgetSettings: saved,
    }),
  )

  await choose('page')
  expect(code()).toContain('position:fixed;inset:0')
  expect(code()).not.toContain('<script>')
})
