import { act } from 'react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { ROUTES } from '@/constants'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { CreateAppPage } from '..'

const controller = vi.hoisted(() => ({
  config: { name: 'Help desk' },
  dialogId: 'app-1',
  saving: false,
  saveStatus: 'saved',
  isDirty: true,
  initialLoading: false,
  initialError: false,
}))
vi.mock('../hooks/use-create-app-page', () => ({
  useCreateAppPage: () => controller,
}))
vi.mock('../components/editor-workspace', () => ({
  EditorWorkspace: () => null,
}))
vi.mock('../components/editor-header', () => ({ EditorHeader: () => null }))
vi.mock('../components/edit-app-dialog', () => ({ EditAppDialog: () => null }))
vi.mock('../components/knowledge-dialog', () => ({
  KnowledgeDialog: () => null,
}))
vi.mock('../components/variable-dialog', () => ({
  VariableDialog: () => null,
}))

const view = createReactHarness()
const EDITOR = `${ROUTES.STUDIO_CREATE_APP}?dialog_id=app-1`
async function open(state: Partial<typeof controller> = {}) {
  Object.assign(controller, {
    isDirty: true,
    initialLoading: false,
    initialError: false,
    ...state,
  })
  const router = createMemoryRouter(
    [
      { path: ROUTES.STUDIO_CREATE_APP, element: <CreateAppPage /> },
      { path: ROUTES.STUDIO, element: <h1>Studio</h1> },
      { path: ROUTES.LOGIN, element: <h1>Sign in</h1> },
    ],
    { initialEntries: [EDITOR] },
  )
  await view.render(<RouterProvider router={router} />)
  return {
    go: (to: string) => act(async () => void (await router.navigate(to))),
    path: () => router.state.location.pathname,
  }
}
const dialog = () => document.querySelector('[role="alertdialog"]')
const click = (key: string) =>
  act(async () =>
    [...document.querySelectorAll('button')]
      .find((button) => button.textContent === i18n.t(key))!
      .click(),
  )
const canUnload = () =>
  window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

it('asks before an unsaved app is left', async () => {
  const { go, path } = await open()
  expect(canUnload()).toBe(false)
  await go(ROUTES.STUDIO)
  expect(path()).toBe(ROUTES.STUDIO_CREATE_APP)
  expect(dialog()?.textContent).toContain(i18n.t('studio.editor.leaveTitle'))
  await click('studio.editor.leaveStay')
  expect(path()).toBe(ROUTES.STUDIO_CREATE_APP)
  await go(ROUTES.STUDIO)
  await click('studio.editor.leaveDiscard')
  expect(path()).toBe(ROUTES.STUDIO)
})

it('does not hold a new id from saving, nor signing in again', async () => {
  const { go, path } = await open()
  await go(`${EDITOR}&tab=1`)
  expect(dialog()).toBeNull()
  await go(ROUTES.LOGIN)
  expect(path()).toBe(ROUTES.LOGIN)
})

it.each([
  { isDirty: false },
  // Without a loaded app the controller counts everything as new.
  { initialLoading: true },
  { initialError: true },
])('has nothing to ask with %o', async (state) => {
  const { go, path } = await open(state)
  expect(canUnload()).toBe(true)
  await go(ROUTES.STUDIO)
  expect(path()).toBe(ROUTES.STUDIO)
})
