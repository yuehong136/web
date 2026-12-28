import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'
import { CreateSearchForm } from '../components/create-search-form'
import { DEFAULT_SEARCH_CONFIG } from '../constants'

const createSearch = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-search-request', () => ({
  useCreateSearch: () => ({ createSearch, isLoading: false }),
}))
vi.mock('@/components/knowledge/KnowledgeBaseSelector', () => ({
  KnowledgeBaseSelector: ({
    id,
    onChange,
    'aria-invalid': invalid,
  }: {
    id: string
    onChange: (ids: string[]) => void
    'aria-invalid'?: boolean
  }) => (
    <button
      id={id}
      type="button"
      aria-invalid={invalid}
      data-testid="knowledge"
      onClick={() => onChange(['kb'])}
    />
  ),
}))

let root: Root
let host: HTMLDivElement
let nativeDialog: ReturnType<typeof stubNativeDialog>
const onClose = vi.fn()
const get = (selector: string) =>
  document.querySelector<HTMLInputElement>(selector)!
const submit = () =>
  act(async () => {
    get('form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    )
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  nativeDialog = stubNativeDialog()
  vi.clearAllMocks()
  await changeLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  nativeDialog.restore()
})

it('leads from one gap to the next, keeps what was filled in, and sends the same request as before', async () => {
  const router = createMemoryRouter(
    [
      { path: '/search', element: <CreateSearchForm onClose={onClose} /> },
      { path: '*', element: null },
    ],
    { initialEntries: ['/search'] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  const name = get('dialog input')
  await submit()
  expect(document.activeElement).toBe(name)
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(name, ' Handbook ')
    name.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await submit()
  expect(document.activeElement).toBe(get('[data-testid=knowledge]'))
  expect(createSearch).not.toHaveBeenCalled()
  await act(async () => get('[data-testid=knowledge]').click())

  createSearch
    .mockRejectedValueOnce(new Error('private-trace'))
    .mockResolvedValue({ search_id: 's1' })
  await submit()
  expect(get('[data-slot="create-error"]')).not.toBeNull()
  expect(document.body.textContent).not.toContain('private-trace')
  expect(onClose).not.toHaveBeenCalled()
  await submit()
  expect(createSearch).toHaveBeenLastCalledWith({
    name: 'Handbook',
    description: undefined,
    search_config: {
      ...DEFAULT_SEARCH_CONFIG,
      kb_ids: ['kb'],
      rerank_id: '',
      web_search: false,
      query_mindmap: false,
      cross_languages: [],
      meta_data_filter: {
        method: 'disabled',
        logic: 'and',
        semi_auto: [],
        manual: [],
      },
    },
  })
  expect(onClose).toHaveBeenCalledOnce()
  expect(router.state.location.pathname).toBe('/search/s1')
})
