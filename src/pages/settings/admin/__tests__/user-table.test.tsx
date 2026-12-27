import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { UserTable } from '../components/user-table'

it('marks the authenticated administrator even when the workspace account differs', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const workspace = {
    email: 'member@example.test',
    nickname: 'Member',
    is_active: true,
  }
  const admin = {
    email: 'manager@example.test',
    nickname: 'Manager',
    is_active: true,
  }
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const actions = {
    onDelete: vi.fn(),
    onChangePassword: vi.fn(),
    onGrantAdmin: vi.fn(),
    onToggleStatus: vi.fn(),
  }
  try {
    await act(async () =>
      root.render(
        <UserTable
          {...actions}
          currentUserEmail={workspace.email}
          users={[
            { ...workspace, is_current: false },
            { ...admin, is_current: true },
          ]}
        />,
      ),
    )
    const badges = container.querySelectorAll('[data-slot="badge"]')
    expect(badges).toHaveLength(1)
    expect(badges[0]?.closest('li')?.textContent).toContain(admin.email)
    await act(async () =>
      root.render(
        <UserTable
          {...actions}
          currentUserEmail={workspace.email}
          users={[workspace, admin]}
        />,
      ),
    )
    expect(
      container.querySelector('[data-slot="badge"]')?.closest('li')
        ?.textContent,
    ).toContain(workspace.email)
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})

it('names the day an account was created on where it is read', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubEnv('TZ', 'Asia/Shanghai')
  await setProductLanguage('en-US')
  const view = createReactHarness()
  const user = { nickname: 'Member', is_active: true }
  try {
    await view.render(
      <UserTable
        onDelete={vi.fn()}
        onChangePassword={vi.fn()}
        onGrantAdmin={vi.fn()}
        onToggleStatus={vi.fn()}
        users={[
          // Half past midnight on the first of December in Shanghai.
          { ...user, email: 'a@b.test', create_date: '2026-11-30T16:30:00' },
          { ...user, email: 'c@d.test', create_date: null },
        ]}
      />,
    )
    const rows = [...document.querySelectorAll('li')]
    expect(rows[0].textContent).toContain('Dec 1, 2026')
    expect(rows[1].textContent).not.toMatch(/Created|Invalid/)
  } finally {
    await view.cleanup()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  }
})
