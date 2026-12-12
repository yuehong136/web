// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PlatformKind, PlatformProvider } from '@/platform'
import type { ApplicationComposition } from '@/platform'
import { ensureLocaleLoaded, setProductLanguage } from '@/locales/i18n'
import { RegisterPage } from '../RegisterPage'

const register = vi.fn()
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ register, isLoading: false }),
}))

const composition: ApplicationComposition = Object.freeze({
  platform: Object.freeze({
    kind: PlatformKind.WEB,
    capabilities: () =>
      Object.freeze({
        desktop: false,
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

let root: Root
let container: HTMLDivElement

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
  register.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <PlatformProvider composition={composition}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </PlatformProvider>,
    ),
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await setProductLanguage('zh-CN')
})

const click = (text: string) =>
  act(async () =>
    Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === text)!
      .click(),
  )

const field = (id: string) =>
  container.querySelector<HTMLInputElement>('#' + id)!

const fill = (id: string, value: string) =>
  act(async () => {
    const input = field(id)
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })

const enterProfile = async () => {
  await fill('nickname', ' 李明 Éva-𐐀 ')
  await fill('email', 'sample@example.invalid')
  await click('Next')
}

const enterPassword = async () => {
  await fill('password', 'example value ')
  await fill('confirmPassword', 'example value ')
}

it('rejects invalid names and emails and sends only the trimmed identity and exact password', async () => {
  await click('Next')
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    'Enter a display name.',
  )
  expect(document.activeElement).toBe(field('nickname'))
  await fill('nickname', '李明 😊')
  await click('Next')
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    'letters, numbers',
  )
  await fill('nickname', '李明')
  await fill('email', 'incomplete')
  await click('Next')
  expect(document.activeElement).toBe(field('email'))
  expect(field('email').getAttribute('aria-invalid')).toBe('true')
  expect(register).not.toHaveBeenCalled()

  await enterProfile()
  expect(document.activeElement).toBe(field('password'))
  await enterPassword()
  await click('Create account')
  expect(register).toHaveBeenCalledOnce()
  expect(register).toHaveBeenCalledWith({
    nickname: '李明 Éva-𐐀',
    email: 'sample@example.invalid',
    password: 'example value ',
  })
})

it('focuses invalid credentials, preserves profile edits and blocks duplicate requests', async () => {
  await enterProfile()
  await fill('password', 'abc')
  await click('Create account')
  expect(document.activeElement).toBe(field('password'))
  expect(field('password').getAttribute('aria-invalid')).toBe('true')
  await fill('password', 'valid example')
  await fill('confirmPassword', 'other example')
  await click('Create account')
  expect(document.activeElement).toBe(field('confirmPassword'))
  expect(field('confirmPassword').getAttribute('aria-describedby')).toBe(
    'confirmPassword-error',
  )
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    'don’t match',
  )
  expect(register).not.toHaveBeenCalled()

  await click('Back')
  expect(document.activeElement).toBe(field('email'))
  expect(field('nickname').value).toBe(' 李明 Éva-𐐀 ')
  expect(field('email').value).toBe('sample@example.invalid')
  await click('Next')
  await enterPassword()
  let release!: () => void
  register.mockImplementationOnce(
    () =>
      new Promise<void>((done) => {
        release = done
      }),
  )
  await click('Create account')
  await click('Create account')
  expect(register).toHaveBeenCalledOnce()
  await act(async () => release())
})

it('keeps the two steps, mismatch and recovery text in Korean', async () => {
  await ensureLocaleLoaded('ko-KR', ['auth', 'common', 'layout'])
  await act(async () => {
    await setProductLanguage('ko-KR')
  })
  expect(container.querySelector('h1')?.textContent).toBe('계정 만들기')
  expect(container.textContent).toContain('총 2단계 중 1단계')
  await fill('nickname', '봄')
  await fill('email', 'sample@example.invalid')
  await click('다음')
  expect(container.querySelector('h1')?.textContent).toBe('비밀번호 설정')
  expect(container.textContent).toContain('총 2단계 중 2단계')
  await fill('password', 'valid example')
  await click('계정 만들기')
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    '비밀번호가 일치하지 않습니다',
  )
  expect(register).not.toHaveBeenCalled()
  await click('이전')
  expect(field('nickname').value).toBe('봄')
})

it('explains a failed sign-up without exposing the server response or logging it', async () => {
  const log = vi.spyOn(console, 'error')
  register.mockRejectedValue(new Error('Registration is disabled'))
  await enterProfile()
  await enterPassword()
  expect(container.querySelector('[role="alert"]')).toBeNull()
  await click('Create account')

  expect(register).toHaveBeenCalledOnce()
  const alert = container.querySelector('[data-auth-alert="error"]')!
  expect(alert.getAttribute('role')).toBe('alert')
  expect(alert.textContent).toBe(
    'Could not create the account. Check your details and try again.',
  )
  expect(container.textContent).not.toContain('Registration is disabled')
  expect(log).not.toHaveBeenCalled()
})
