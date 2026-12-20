import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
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
