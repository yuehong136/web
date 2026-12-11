// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const login = vi.fn<(...values: unknown[]) => Promise<void>>()
vi.mock('@/stores/auth', () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({ login, isLoading: false }),
}))
vi.mock('react-i18next', async (original) => ({
  ...(await original<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}))

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  login.mockReset().mockResolvedValue()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.doUnmock('../components/login-validation')
  vi.resetModules()
  vi.unstubAllGlobals()
})

async function open() {
  const { LoginForm } = await import('../components/login-form')
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/auth/login']}>
        <LoginForm />
      </MemoryRouter>,
    ),
  )
}

async function submit(email: string, password: string) {
  const type = (kind: string, text: string) => {
    const input = container.querySelector<HTMLInputElement>(
      `input[type="${kind}"]`,
    )!
    // The prototype's setter: React tracks the element's own `value` and
    // would see no change.
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  await act(async () => {
    type('email', email)
    type('password', password)
  })
  await act(async () => {
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    // The rules are a module of their own, fetched when the form is checked.
    await vi.dynamicImportSettled()
  })
  await act(async () => {})
}

it('reports an address that is not an email address and does not sign in', async () => {
  await open()

  await submit('not-an-address', 'secret')

  expect(container.textContent).toContain('auth.login.validation.email')
  expect(login).not.toHaveBeenCalled()
})

it('reports a password that is too short', async () => {
  await open()

  await submit('someone@example.test', 'abc')

  expect(container.textContent).toContain('auth.login.validation.password')
  expect(container.textContent).not.toContain('auth.login.validation.email')
  expect(login).not.toHaveBeenCalled()
})

it('signs in with what was entered once it is valid', async () => {
  await open()

  await submit('someone@example.test', 'secret')

  expect(login).toHaveBeenCalledWith('someone@example.test', 'secret', false)
})

it('leaves the check to the server when the rules cannot be fetched', async () => {
  vi.doMock('../components/login-validation', () => {
    throw new Error('Failed to fetch dynamically imported module')
  })
  await open()

  await submit('not-an-address', 'abc')

  expect(container.textContent).not.toContain('auth.login.validation')
  expect(login).toHaveBeenCalledWith('not-an-address', 'abc', false)
})
