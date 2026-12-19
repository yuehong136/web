// @vitest-environment jsdom
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppShell } from '@/components/layout/app-shell'
import { Input } from '@/components/ui/input'
import { useUIStore } from '@/stores'
import { changeLanguage } from '@/locales/i18n'
import { TemplateCategorySidebar } from '../template-category-sidebar'
import {
  ALL_CATEGORY_KEY,
  CATEGORY_ORDER,
  categoryLabelKey,
  templateCategoryKeys,
} from '../template-category-config'

vi.mock('@/components/layout/sidebar-utilities', () => ({
  SidebarUtilities: () => <button>Account</button>,
}))
vi.mock('@/components/layout/SidebarConversations', () => ({
  SidebarConversations: () => null,
}))
// The rows ask for one label key per category, so the calls count their renders.
vi.mock('../template-category-config', async (original) => {
  const actual = await original<typeof import('../template-category-config')>()
  return { ...actual, categoryLabelKey: vi.fn(actual.categoryLabelKey) }
})

const COUNTS = { [ALL_CATEGORY_KEY]: 3, agent: 2 }
let container: HTMLDivElement
let root: Root

function Page() {
  const [keyword, setKeyword] = React.useState('')
  const [selected, setSelected] = React.useState(ALL_CATEGORY_KEY)
  return (
    <>
      <TemplateCategorySidebar
        value={selected}
        onChange={setSelected}
        counts={COUNTS}
      />
      <Input
        aria-label="Search templates"
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
      />
    </>
  )
}
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const rows = () =>
  Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      '[data-secondary-panel] button[aria-pressed]',
    ),
  )
const pressed = () =>
  rows().findIndex((row) => row.getAttribute('aria-pressed') === 'true')

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: true }),
  )
  useUIStore.setState({ sidebarCollapsed: false })
  await changeLanguage('en-US')
  vi.mocked(categoryLabelKey).mockClear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('leaves the category rows as drawn while the page renders for its search field, and follows a new selection', async () => {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/agent-templates']}>
        <AppShell>
          <Page />
        </AppShell>
      </MemoryRouter>,
    ),
  )
  expect(rows()).toHaveLength(CATEGORY_ORDER.length)
  expect(pressed()).toBe(0)
  expect(rows()[0].textContent).toContain('3')
  const drawn = vi.mocked(categoryLabelKey).mock.calls.length
  const search = container.querySelector<HTMLInputElement>(
    'input[aria-label="Search templates"]',
  )!
  for (const keyword of ['r', 're', 'res']) await type(search, keyword)
  expect(search.value).toBe('res')
  expect(vi.mocked(categoryLabelKey).mock.calls).toHaveLength(drawn)
  const agent = CATEGORY_ORDER.findIndex((category) => category.key === 'agent')
  await act(async () => rows()[agent].click())
  expect(pressed()).toBe(agent)
  expect(vi.mocked(categoryLabelKey).mock.calls.length).toBeGreaterThan(drawn)
})

it('keeps both primary and featured categories and counts each once', () => {
  expect([
    ...templateCategoryKeys({
      canvas_type: 'Agent',
      canvas_types: ['Agent', 'Recommended', 'recommended'],
    }),
  ]).toEqual(['agent', 'recommended'])
  expect([...templateCategoryKeys({ canvas_type: null })]).toEqual(['other'])
})
