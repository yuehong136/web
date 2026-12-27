// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { adminAPI, getAdminToken, setAdminToken } from '@/api/admin'
import { AdminGate } from '@/pages/settings/admin/components/admin-gate'
import { toast } from '@/lib/toast'

vi.mock('@/lib/toast', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/pages/settings/admin/components/admin-login-form', () => ({
  AdminLoginForm: () => <div>Sign in</div>,
}))

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  root = createRoot(container)
  setAdminToken('Bearer current.admin.session')
})

afterEach(() => {
  act(() => root.unmount())
  setAdminToken(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

async function clickLogout() {
  vi.spyOn(adminAPI, 'verify').mockResolvedValue(null)
  await act(async () => {
    root.render(
      <AdminGate>
        {(logout) => <button onClick={logout}>Log out</button>}
      </AdminGate>,
    )
  })
  await act(async () => container.querySelector('button')!.click())
  expect(container.textContent).toContain('Sign in')
  expect(getAdminToken()).toBeNull()
}

it('posts the original credential and leaves a later login intact', async () => {
  let finish!: (response: Response) => void
  const request = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve
      }),
  )
  vi.stubGlobal('fetch', request)
  await clickLogout()
  expect(request).toHaveBeenCalledTimes(1)
  expect(request).toHaveBeenCalledWith(
    expect.stringMatching(/\/logout$/),
    expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: 'Bearer current.admin.session',
      }),
      body: undefined,
    }),
  )
  setAdminToken('next.admin.session')
  await act(async () => finish(Response.json({ code: 0, data: true })))
  expect(getAdminToken()).toBe('next.admin.session')
  expect(toast.error).not.toHaveBeenCalled()
})

it('clears the local session and reports a failed server logout', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
  await clickLogout()
  expect(toast.error).toHaveBeenCalledOnce()
})

it('ignores a verification failure for a superseded credential', async () => {
  let reject!: (error: Error) => void
  vi.spyOn(adminAPI, 'verify').mockImplementation(
    () =>
      new Promise<null>((_, fail) => {
        reject = fail
      }),
  )
  await act(async () => {
    root.render(<AdminGate>{() => <span>Account</span>}</AdminGate>)
  })
  setAdminToken('next.admin.session')
  await act(async () => reject(new Error('expired')))
  expect(getAdminToken()).toBe('next.admin.session')
  expect(container.textContent).toBe('Account')
})
