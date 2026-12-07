// @vitest-environment jsdom
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import type { LoginOptions } from '@/api/web-login'
import { setProductLanguage } from '@/locales/i18n'
import { LoginConversation } from '../components/login-conversation'

const login = vi.fn()
vi.mock('@/stores/auth', () => ({
  useAuthStore: (select: (value: unknown) => unknown) => select({ login }),
}))
let options: LoginOptions | undefined
vi.mock('@/hooks/use-web-login-request', () => ({
  useLoginOptions: () => ({ data: options, isSuccess: options !== undefined }),
}))
const startFeishuFlow = vi.fn()
vi.mock('../feishu/start-feishu', () => ({
  startFeishuFlow: (...args: unknown[]) => startFeishuFlow(...args),
}))

const withFeishu = (password = true): LoginOptions => ({
  password: { enabled: password, registration: false },
  feishu: { enabled: true, domain: 'feishu', registration: 'approval' },
})
const passwordOnly: LoginOptions = {
  password: { enabled: true, registration: false },
  feishu: { enabled: false, domain: 'feishu', registration: 'approval' },
}

let root: Root
let container: HTMLDivElement
let where = ''

function Where() {
  const location = useLocation()
  useLayoutEffect(() => {
    where = `${location.pathname}${location.search}`
  })
  return null
}

const render = async (entry: string | { pathname: string; state: unknown }) =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Where />
        <Routes>
          <Route path="/auth/login" element={<LoginConversation desktop={false} />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    ),
  )

const text = () => container.textContent ?? ''
const field = () => container.querySelector('input') as HTMLInputElement | null
const button = (name: string) =>
  [...container.querySelectorAll('button')].find(
    (candidate) =>
      candidate.textContent?.trim() === name ||
      candidate.getAttribute('aria-label') === name,
  ) as HTMLButtonElement
const type = async (value: string) =>
  act(async () => {
    const input = field()!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      input,
      value,
    )
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const click = async (target: HTMLElement) => act(async () => target.click())

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await setProductLanguage('en-US')
  login.mockReset()
  startFeishuFlow.mockReset()
  localStorage.clear()
  options = passwordOnly
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

describe('sign-in conversation', () => {
  it('asks for the email, then the password, and lands where the user was going', async () => {
    login.mockResolvedValue(undefined)
    await render({ pathname: '/auth/login', state: { from: '/knowledge?tab=2' } })
    expect(text()).toMatch(/First, let’s confirm who you are\./)
    expect(field()?.type).toBe('email')

    await type('not-an-email')
    await click(button('Continue'))
    expect(text()).toContain('Enter a valid email address')
    expect(field()?.type).toBe('email')

    await type('ada@example.com')
    await click(button('Continue'))
    expect(field()?.type).toBe('password')
    expect(text()).toContain('ada@example.com')

    await type('secret')
    await click(button('Continue'))
    expect(login).toHaveBeenCalledWith('ada@example.com', 'secret')
    expect(where).toBe('/knowledge?tab=2')
  })

  it('goes back to the email with the address still filled in', async () => {
    await render('/auth/login')
    await type('ada@example.com')
    await click(button('Continue'))
    const chip = [...container.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes('ada@example.com'),
    )!
    await click(chip)
    expect(field()?.type).toBe('email')
    expect(field()?.value).toBe('ada@example.com')
  })

  it('says a wrong password plainly and points at Feishu when it is on', async () => {
    options = withFeishu()
    login.mockRejectedValue(new APIError(200, '109', 'Email and password do not match!'))
    await render('/auth/login')
    await type('ada@example.com')
    await click(button('Continue'))
    await click(button('Enter password'))
    await type('wrong')
    await click(button('Continue'))
    expect(text()).toContain(
      'That email and password don’t match. If you’ve linked Feishu, sign in with it and skip the password.',
    )
    expect(field()?.getAttribute('aria-invalid')).toBe('true')
  })

  it('offers Feishu or the password once Feishu is on, and starts the flow', async () => {
    options = withFeishu()
    startFeishuFlow.mockReturnValue(new Promise(() => {}))
    await render({ pathname: '/auth/login', state: { from: '/memory' } })
    expect(field()?.placeholder).toBe(
      'Enter your work email, or continue with Feishu below',
    )
    await type('ada@example.com')
    await click(button('Continue'))
    expect(text()).toContain('Feishu sign-in is on here.')
    expect(field()).toBeNull()

    await click(button('Continue with Feishu'))
    expect(startFeishuFlow).toHaveBeenCalledWith('login', '/memory')
    expect(text()).toContain('Opening the Feishu authorization page…')
  })

  it('continues as the account last used on this device', async () => {
    options = withFeishu()
    localStorage.setItem(
      'feishu-login:last-account',
      JSON.stringify({ name: 'Ada', avatarUrl: null }),
    )
    startFeishuFlow.mockResolvedValue({ started: false, outcome: 'disabled' })
    await render('/auth/login')
    // The avatar's monogram is part of the button's text.
    const remembered = [...container.querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.endsWith('Continue as Ada'),
    )!
    expect(remembered.title).toBe(
      'The account last signed in with Feishu on this device',
    )
    await click(remembered)
    expect(startFeishuFlow).toHaveBeenCalledWith('login', '/home')
    expect(text()).toContain('Feishu sign-in is turned off.')
  })

  it('shows only Feishu when password sign-in is off', async () => {
    options = withFeishu(false)
    await render('/auth/login')
    expect(field()).toBeNull()
    expect(button('Continue with Feishu')).toBeTruthy()
  })

  it('says so when no method is on', async () => {
    options = {
      password: { enabled: false, registration: false },
      feishu: { enabled: false, domain: 'feishu', registration: 'closed' },
    }
    await render('/auth/login')
    expect(text()).toContain('No sign-in method is turned on here yet.')
    expect(field()).toBeNull()
  })

  it('consumes only the expired flag and says the session expired', async () => {
    await render('/auth/login?expired=true&from=studio')
    expect(where).toBe('/auth/login?from=studio')
    expect(text()).toContain('You were away for a while and your session expired.')
  })
})
