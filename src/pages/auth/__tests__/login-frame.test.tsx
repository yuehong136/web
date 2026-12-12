import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConversationFrame } from '../components/conversation-frame'
import { RegisterPage } from '../RegisterPage'
import { PlatformKind, PlatformProvider } from '@/platform'
import type { ApplicationComposition } from '@/platform'
import { setProductLanguage } from '@/locales/i18n'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ register: vi.fn(), isLoading: false }),
}))

const composition = (kind: PlatformKind): ApplicationComposition =>
  Object.freeze({
    platform: Object.freeze({
      kind,
      capabilities: () =>
        Object.freeze({
          desktop: kind === PlatformKind.DESKTOP,
          nativeMenu: false,
          updater: false,
          notifications: false,
          localAgent: false,
          pty: false,
          localMcp: false,
        }),
    }),
    commandSource: Object.freeze({ subscribe: () => () => {} }),
  })

describe('ConversationFrame', () => {
  afterEach(async () => {
    await setProductLanguage('zh-CN')
  })

  it('shares the brand and signed-out language controls on web and desktop', async () => {
    await setProductLanguage('en-US')
    for (const desktop of [false, true]) {
      const markup = renderToStaticMarkup(
        <ConversationFrame desktop={desktop}>
          <div>shared-login-form</div>
        </ConversationFrame>,
      )
      expect(markup).toContain(
        `data-auth-frame="${desktop ? 'desktop' : 'web'}"`,
      )
      expect(markup).toContain('data-brand-mark')
      expect(markup).toContain('Cairvo')
      expect(markup).toContain('shared-login-form')
      expect(markup).toContain('<select')
      expect(markup).not.toContain('<img')
      expect(markup).not.toMatch(/bg-linear|from-|to-black/)
    }
  })

  it('renders registration in the same frame without hard-coded copy', async () => {
    await setProductLanguage('en-US')
    const markup = renderToStaticMarkup(
      <PlatformProvider composition={composition(PlatformKind.WEB)}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </PlatformProvider>,
    )
    expect(markup).toContain('data-auth-frame="web"')
    expect(markup).toContain('Create your account')
    expect(markup).toContain('Step 1 of 2')
    expect(markup).toContain('Display name')
    expect(markup).toContain('Already have an account?')
    // Language names stay in their own language, including on an English page.
    expect(markup).toContain('>简体中文</option>')
    expect(markup.replace(/<option\b[^>]*>[^<]*<\/option>/g, '')).not.toMatch(
      /[一-鿿]/,
    )
  })
})
