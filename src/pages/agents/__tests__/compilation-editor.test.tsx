import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  compilationAPI,
  type CompilationGroup,
} from '@/api/knowledge-compilation'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { ROUTES } from '@/constants'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import CompilationEditor from '../compilation-editor'

vi.mock('@/hooks/use-llm-request', () => ({
  useLLMGroupedOptions: () => ({ options: [], knownOptions: [] }),
}))
vi.mock('@/components/models/model-select', () => ({ ModelSelect: () => null }))
const { render, cleanup } = createReactHarness()
const initial = useAuthStore.getState().user
const user = (id: string) => ({
  id,
  tenant_id: id,
  email: '',
  username: id,
  is_active: true,
  created_at: '',
  updated_at: '',
})
let client: QueryClient
const group: CompilationGroup = {
  id: 'known',
  name: 'Places',
  scope: 'file',
  templates: [
    { id: 'first', kind: 'session_graph', name: 'Custom rules', config: {} },
  ],
}
const mount = async (path: string) => {
  const router = createMemoryRouter(
    [
      { path: ROUTES.AGENT_COMPILATION, element: <CompilationEditor /> },
      { path: ROUTES.AGENTS, element: <h1>List</h1> },
    ],
    { initialEntries: [path] },
  )
  await render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}
const until = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    check()
  })
const submit = async () =>
  act(async () =>
    document.querySelector<HTMLButtonElement>('button[type=submit]')!.click(),
  )
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  useAuthStore.setState({ user: user('self') })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(compilationAPI, 'groups').mockResolvedValue({ groups: [], total: 0 })
  vi.spyOn(compilationAPI, 'templates').mockResolvedValue([])
  vi.spyOn(compilationAPI, 'saveGroup').mockResolvedValue(group)
})
afterEach(async () => {
  await cleanup()
  useAuthStore.setState({ user: initial })
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('gates edits on the scoped detail request and replaces the form on account change', async () => {
  const detail = vi
    .spyOn(compilationAPI, 'group')
    .mockResolvedValueOnce(group)
    .mockRejectedValue(new Error('private detail error'))
  await mount('/agents/compilation/known')
  await until(() =>
    expect(document.querySelector('input')?.value).toBe('Places'),
  )
  expect(compilationAPI.groups).not.toHaveBeenCalled()
  await act(async () => useAuthStore.setState({ user: user('other') }))
  await until(() =>
    expect(document.querySelector('[role=alert]')).not.toBeNull(),
  )
  expect(document.body.textContent).not.toContain('private detail error')
  expect(document.querySelector('form')).toBeNull()
  expect(detail).toHaveBeenCalledTimes(2)
  expect(compilationAPI.saveGroup).not.toHaveBeenCalled()
})
it('retains legacy session children, invalidates both catalogs and returns to the originating page', async () => {
  vi.spyOn(compilationAPI, 'group').mockResolvedValue(group)
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const router = await mount(
    '/agents/compilation/known?type=compilation_template_group&page=3',
  )
  await until(() =>
    expect(document.querySelector('input')?.value).toBe('Places'),
  )
  await submit()
  expect(document.querySelector<HTMLInputElement>('section input')?.value).toBe(
    'Custom rules',
  )
  await submit()
  await until(() => expect(router.state.location.pathname).toBe('/agents'))
  expect(router.state.location.search).toBe(
    '?type=compilation_template_group&page=3',
  )
  expect(compilationAPI.saveGroup).toHaveBeenCalledOnce()
  expect(vi.mocked(compilationAPI.saveGroup).mock.calls[0][0]).toMatchObject({
    id: 'known',
    templates: group.templates,
  })
  expect(invalidate).toHaveBeenCalledWith({
    queryKey: ['compilation', 'groups'],
  })
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['agent', 'list'] })
})
