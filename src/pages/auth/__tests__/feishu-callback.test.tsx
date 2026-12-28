// @vitest-environment jsdom
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LoginOptions } from '@/api/web-login'
import { setProductLanguage } from '@/locales/i18n'
import { FeishuCallbackPage } from '../FeishuCallbackPage'
import {
  autoSignInSuppressed,
  findInClientFlow,
  readRememberedFeishuAccount,
  saveFlow,
  suppressAutoSignIn,
} from '../feishu/flow-storage'
import { FeishuAccessError } from '../feishu/in-client'

const startSession = vi.fn()
vi.mock('@/stores/auth', () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({ startSession }),
}))
const options: LoginOptions = {
  password: { enabled: true, registration: false },
  feishu: { enabled: true, domain: 'feishu', registration: 'approval' },
}
vi.mock('@/hooks/use-web-login-request', () => ({
  useLoginOptions: () => ({ data: options, isSuccess: true }),
}))
vi.mock('@/platform', async (original) => ({
  ...(await original<typeof import('@/platform')>()),
  usePlatform: () => ({ kind: 'web' }),
}))
const api = vi.hoisted(() => ({
  completeFeishu: vi.fn(),
  completeFeishuLink: vi.fn(),
  registerFeishu: vi.fn(),
  linkFeishu: vi.fn(),
}))
vi.mock('@/api/web-login', () => ({ webLoginAPI: api }))
const startFeishuFlow = vi.fn()
vi.mock('../feishu/start-feishu', () => ({
  startFeishuFlow: (...args: unknown[]) => startFeishuFlow(...args),
}))
const requestFeishuAccess = vi.fn()
vi.mock('../feishu/in-client', async (original) => ({
  ...(await original<typeof import('../feishu/in-client')>()),
  requestFeishuAccess: (...args: unknown[]) => requestFeishuAccess(...args),
}))

const user = {
  id: 'u1',
  email: 'ada@example.com',
  username: 'ada',
  nickname: 'Ada',
  tenant_id: 't1',
  is_active: true,
  created_at: '',
  updated_at: '',
}
const profile = {
  name: 'Ada Feishu',
  avatar_url: 'https://cdn.test/a.png',
  tenant_key: 'tk_org',
}

let root: Root
let container: HTMLDivElement
let where = ''
let landedState: unknown = null
let counter = 0

function Where() {
  const location = useLocation()
  useLayoutEffect(() => {
    where = `${location.pathname}${location.search}`
    landedState = location.state
  })
  return null
}

/** Starts a flow in this "tab" and returns from Feishu with its state. */
const returnFromFeishu = async (
  intent: 'login' | 'link' = 'login',
  query = 'code=c0de',
) => {
  counter += 1
  const state = `st${counter}`
  saveFlow(state, { flowSecret: 'fs', intent, returnTo: '/memory' }, 600)
  await act(async () =>
    root.render(
      <MemoryRouter
        initialEntries={[`/auth/feishu/callback?state=${state}&${query}`]}
      >
        <Where />
        <Routes>
          <Route
            path="/auth/feishu/callback"
            element={<FeishuCallbackPage />}
          />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    ),
  )
  return state
}

/** The sign-in page started an in-client flow and opened this page bare. */
const openInClient = async (intent: 'login' | 'link' = 'login') => {
  counter += 1
  const state = `ic${counter}`
  saveFlow(
    state,
    {
      flowSecret: 'fs',
      intent,
      returnTo: '/memory',
      inClient: true,
      appId: 'cli_app',
    },
    600,
  )
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/auth/feishu/callback']}>
        <Where />
        <Routes>
          <Route
            path="/auth/feishu/callback"
            element={<FeishuCallbackPage />}
          />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    ),
  )
  return state
}

const text = () => container.textContent ?? ''
const button = (name: string) =>
  [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === name,
  ) as HTMLButtonElement
const click = async (target: HTMLElement) => act(async () => target.click())
const fill = async (label: string, value: string) =>
  act(async () => {
    const input = [...container.querySelectorAll('input')].find(
      (candidate) =>
        container.querySelector(`label[for="${candidate.id}"]`)?.textContent ===
        label,
    )!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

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
  Object.values(api).forEach((mock) => mock.mockReset())
  startSession.mockReset()
  startFeishuFlow.mockReset()
  requestFeishuAccess.mockReset()
  sessionStorage.clear()
  localStorage.clear()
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

describe('Feishu callback', () => {
  it('signs a bound account in, forgets the code and lands where the user was going', async () => {
    api.completeFeishu.mockResolvedValue({
      result: { outcome: 'signed_in', user, profile, account_created: false },
      session: 'jwt',
    })
    const state = await returnFromFeishu()
    expect(api.completeFeishu).toHaveBeenCalledWith({
      state,
      flow_secret: 'fs',
      code: 'c0de',
    })
    expect(startSession).toHaveBeenCalledWith('jwt', user)
    expect(where).toBe('/memory')
    // Remembered for "Continue as" on this browser, with the Feishu avatar.
    expect(readRememberedFeishuAccount()).toEqual({
      name: 'Ada',
      avatarUrl: 'https://cdn.test/a.png',
    })
  })

  it('files a request for a first visit when registration needs approval', async () => {
    api.completeFeishu.mockResolvedValue({
      result: {
        outcome: 'account_not_found',
        ticket: 'tk1',
        registration: 'approval',
        profile,
      },
      session: null,
    })
    await returnFromFeishu()
    expect(where).toBe('/auth/feishu/callback')
    expect(text()).toContain(
      'Hi, Ada Feishu. This Feishu account is new to Cairvo.',
    )

    api.registerFeishu.mockResolvedValue({
      result: {
        outcome: 'pending_approval',
        registration: 'approval',
        profile,
      },
      session: null,
    })
    await click(button('Request access'))
    expect(api.registerFeishu).toHaveBeenCalledWith('tk1')
    expect(text()).toContain(
      'Your access request is in, waiting for an administrator.',
    )
    expect(text()).toContain('Waiting for an administrator')
    expect(startSession).not.toHaveBeenCalled()
  })

  it('links an existing account after one wrong password', async () => {
    api.completeFeishu.mockResolvedValue({
      result: {
        outcome: 'account_not_found',
        ticket: 'tk2',
        registration: 'closed',
        profile,
      },
      session: null,
    })
    await returnFromFeishu()
    expect(text()).toContain('sign-up is closed here')
    await click(button('I have an account, link it'))
    expect(text()).toContain('Link an existing account')

    api.linkFeishu.mockResolvedValueOnce({
      result: { outcome: 'invalid_credentials', ticket: 'tk2', profile },
      session: null,
    })
    await fill('Account email', 'ada@example.com')
    await fill('Account password', 'wrong')
    await click(button('Verify and link'))
    expect(api.linkFeishu).toHaveBeenCalledWith({
      ticket: 'tk2',
      email: 'ada@example.com',
      password: 'wrong',
    })
    expect(text()).toContain('That email and password don’t match.')

    api.linkFeishu.mockResolvedValueOnce({
      result: { outcome: 'linked', user },
      session: 'jwt2',
    })
    await fill('Account password', 'right')
    await click(button('Verify and link'))
    expect(startSession).toHaveBeenCalledWith('jwt2', user)
    expect(text()).toContain(
      'Linked. Feishu and your password now open the same account.',
    )
    expect(text()).toContain('ada@example.com')
    await click(button('Continue'))
    expect(where).toBe('/memory')
  })

  it('asks for a password link when the organisation admits existing accounts only', async () => {
    api.completeFeishu.mockResolvedValue({
      result: {
        outcome: 'link_required',
        ticket: 'tk3',
        registration: 'closed',
        profile,
      },
      session: null,
    })
    await returnFromFeishu()
    expect(text()).toContain(
      'Your organization lets only existing accounts into Cairvo.',
    )
    expect(text()).toContain('tk_org')
    await click(button('I have an account, link it'))

    // The organisation still decides after the password: here, not a member yet.
    api.linkFeishu.mockResolvedValueOnce({
      result: { outcome: 'not_a_member', profile },
      session: null,
    })
    await fill('Account email', 'ada@example.com')
    await fill('Account password', 'right')
    await click(button('Verify and link'))
    expect(text()).toContain(
      'Your Cairvo account isn’t a member of this organization yet.',
    )
    expect(startSession).not.toHaveBeenCalled()
    expect(button('Copy request details')).toBeTruthy()
  })

  it('returns a settings link to the settings page', async () => {
    api.completeFeishuLink.mockResolvedValue({ outcome: 'linked' })
    await returnFromFeishu('link')
    expect(api.completeFeishu).not.toHaveBeenCalled()
    expect(where).toBe('/settings/login-methods')
    expect(landedState).toEqual({ feishuLinked: true })
    expect(startSession).not.toHaveBeenCalled()
  })

  it('names the organisation an administrator must allow and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('isSecureContext', true)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    api.completeFeishu.mockResolvedValue({
      result: { outcome: 'tenant_not_allowed', profile },
      session: null,
    })
    await returnFromFeishu()
    expect(text()).toContain('tk_org')
    await click(button('Copy request details'))
    expect(writeText).toHaveBeenCalledWith(
      'Request for a Cairvo account\nFeishu account: Ada Feishu\nFeishu organization: tk_org',
    )
    expect(button('Copied')).toBeTruthy()
  })

  it('answers a callback without its tab record as expired and starts over', async () => {
    startFeishuFlow.mockReturnValue(new Promise(() => {}))
    await act(async () =>
      root.render(
        <MemoryRouter
          initialEntries={['/auth/feishu/callback?state=elsewhere&code=c']}
        >
          <Routes>
            <Route
              path="/auth/feishu/callback"
              element={<FeishuCallbackPage />}
            />
          </Routes>
        </MemoryRouter>,
      ),
    )
    expect(api.completeFeishu).not.toHaveBeenCalled()
    expect(text()).toContain('This sign-in request expired.')
    await click(button('Continue with Feishu again'))
    expect(startFeishuFlow).toHaveBeenCalledWith('login', '/home')
  })

  it('says the user cancelled and offers both ways on', async () => {
    api.completeFeishu.mockResolvedValue({
      result: { outcome: 'access_denied' },
      session: null,
    })
    await returnFromFeishu('login', 'error=access_denied')
    expect(api.completeFeishu).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'access_denied' }),
    )
    expect(text()).toContain('You cancelled on Feishu, so nothing was shared.')
    await click(button('Use email instead'))
    expect(where).toBe('/auth/login')
    // Back on the sign-in page: keep the target, do not sign in on its own.
    expect(landedState).toEqual({ from: '/memory' })
    expect(autoSignInSuppressed()).toBe(true)
  })
})

describe('Feishu callback inside the Feishu client', () => {
  it('asks the client for the code and signs in without a redirect', async () => {
    suppressAutoSignIn()
    let answer: (code: string) => void = () => {}
    requestFeishuAccess.mockReturnValue(
      new Promise<string>((resolve) => {
        answer = resolve
      }),
    )
    api.completeFeishu.mockResolvedValue({
      result: { outcome: 'signed_in', user, profile, account_created: false },
      session: 'jwt',
    })
    const state = await openInClient()
    expect(requestFeishuAccess).toHaveBeenCalledTimes(1)
    expect(requestFeishuAccess).toHaveBeenCalledWith('cli_app', state)
    expect(text()).toContain('Signing you in with Feishu…')
    await act(async () => answer('c0de'))
    expect(api.completeFeishu).toHaveBeenCalledWith({
      state,
      flow_secret: 'fs',
      code: 'c0de',
    })
    expect(startSession).toHaveBeenCalledWith('jwt', user)
    expect(where).toBe('/memory')
    expect(findInClientFlow()).toBeNull()
    // A sign-in lifts an earlier sign-out's hold on automatic sign-in.
    expect(autoSignInSuppressed()).toBe(false)
  })

  it('offers the authorize page or email after a refusal, with the errno', async () => {
    requestFeishuAccess.mockRejectedValue(
      new FeishuAccessError('cancelled', 2700002, 'refused'),
    )
    await openInClient()
    expect(text()).toContain('Couldn’t sign you in automatically.')
    expect(text()).toContain(
      'You may have declined in the Feishu prompt, or your Feishu app may be out of date.',
    )
    expect(container.querySelector('details')?.textContent).toContain(
      'Error code: 2700002',
    )
    expect(startFeishuFlow).not.toHaveBeenCalled()
    expect(findInClientFlow()).toBeNull()

    startFeishuFlow.mockReturnValue(new Promise(() => {}))
    await click(button('Authorize in Feishu'))
    expect(startFeishuFlow).toHaveBeenCalledWith('login', '/memory')
    // On its way to Feishu: the other way out waits.
    expect(button('Sign in with email').disabled).toBe(true)
  })

  it('takes a refusal back to the sign-in page, which stays put', async () => {
    requestFeishuAccess.mockRejectedValue(
      new FeishuAccessError('cancelled', 2700002, 'refused'),
    )
    await openInClient()
    await click(button('Sign in with email'))
    expect(where).toBe('/auth/login')
    expect(landedState).toEqual({ from: '/memory' })
    expect(autoSignInSuppressed()).toBe(true)
  })

  it('switches to the authorize page on its own when the client cannot ask', async () => {
    requestFeishuAccess.mockRejectedValue(
      new FeishuAccessError('unsupported', 103, 'client-too-old'),
    )
    startFeishuFlow.mockReturnValue(new Promise(() => {}))
    await openInClient()
    expect(startFeishuFlow).toHaveBeenCalledWith('login', '/memory')
    expect(text()).not.toContain('Couldn’t sign you in automatically.')
  })

  it('shows the answer when the authorize page cannot be opened either', async () => {
    requestFeishuAccess.mockRejectedValue(
      new FeishuAccessError('failed', null, 'ready-timeout'),
    )
    startFeishuFlow.mockResolvedValue({ started: false, outcome: 'disabled' })
    await openInClient()
    expect(startFeishuFlow).toHaveBeenCalledWith('login', '/memory')
    expect(
      container.querySelector('[data-feishu-moment="disabled"]'),
    ).toBeTruthy()
  })

  it('says the client never answered, and leads a link back to the sign-in methods', async () => {
    requestFeishuAccess.mockRejectedValue(
      new FeishuAccessError('timed-out', null, 'request-timeout'),
    )
    await openInClient('link')
    // Its dialog may still be open: ask, do not switch flows, and do not
    // claim the user declined.
    expect(text()).toContain('Feishu didn’t answer.')
    expect(text()).not.toContain('You may have declined')
    expect(startFeishuFlow).not.toHaveBeenCalled()
    expect(container.querySelector('details')?.textContent).toContain(
      'No error code',
    )
    await click(button('Back to sign-in methods'))
    expect(where).toBe('/settings/login-methods')
    expect(autoSignInSuppressed()).toBe(false)
  })

  it('finishes a link through the client', async () => {
    requestFeishuAccess.mockResolvedValue('c0de')
    api.completeFeishuLink.mockResolvedValue({ outcome: 'linked' })
    const state = await openInClient('link')
    await act(async () => {})
    expect(api.completeFeishuLink).toHaveBeenCalledWith({
      state,
      flow_secret: 'fs',
      code: 'c0de',
    })
    expect(where).toBe('/settings/login-methods')
    expect(landedState).toEqual({ feishuLinked: true })
  })

  it('answers as expired with no query and no pending in-client flow', async () => {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/auth/feishu/callback']}>
          <Routes>
            <Route
              path="/auth/feishu/callback"
              element={<FeishuCallbackPage />}
            />
          </Routes>
        </MemoryRouter>,
      ),
    )
    expect(requestFeishuAccess).not.toHaveBeenCalled()
    expect(text()).toContain('This sign-in request expired.')
  })
})
