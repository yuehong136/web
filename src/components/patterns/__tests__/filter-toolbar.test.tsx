import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'
import '../filter-sheet'
import { FilterToolbar, type FilterToolbarProps } from '../filter-toolbar'

let root: Root
let host: HTMLDivElement
let nativeDialog: ReturnType<typeof stubNativeDialog>
const onFilterChange = vi.fn()
const onClearFilters = vi.fn()
const onSort = vi.fn()
const onView = vi.fn()

const render = (type: string[], tags: string[]) => {
  const props: FilterToolbarProps = {
    search: { value: '', onChange: vi.fn(), placeholder: 'Search' },
    filters: [
      {
        key: 'type',
        label: 'Type',
        selection: 'single',
        value: type,
        options: [
          { value: 'agent', label: 'Agent' },
          { value: 'pipeline', label: 'Pipeline' },
        ],
      },
      {
        key: 'tags',
        label: 'Tags',
        value: tags,
        options: [
          { value: 'ops', label: 'ops', count: 3 },
          { value: 'hr', label: 'hr' },
        ],
      },
      { key: 'owner', label: 'Owner', value: [], options: [] },
    ],
    onFilterChange,
    onClearFilters,
    sort: {
      value: 'updated',
      options: [
        { value: 'updated', label: 'Recently updated' },
        { value: 'name', label: 'Name' },
      ],
      onChange: onSort,
    },
    view: { value: 'grid', onChange: onView },
    resultLabel: 'Show 4 results',
  }
  return act(async () => {
    root.render(<FilterToolbar {...props} />)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}
const byText = (text: string) =>
  [
    ...document.querySelectorAll<HTMLElement>(
      '[role=dialog] button, [role=dialog] label',
    ),
  ].find((element) => element.textContent?.startsWith(text))!
const click = (element: HTMLElement) =>
  act(async () => {
    element.click()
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

it('lists what is chosen as chips that say what they remove', async () => {
  await render(['agent'], ['ops', 'gone'])
  const chips = [
    ...host.querySelectorAll<HTMLButtonElement>('[data-slot="filter-value"]'),
  ]
  // A value without a name in the menu can still be seen and removed.
  expect(chips.map((chip) => chip.getAttribute('aria-label'))).toEqual([
    'Remove filter: Type Agent',
    'Remove filter: Tags ops',
    'Remove filter: Tags gone',
  ])
  await click(chips[1])
  expect(onFilterChange).toHaveBeenCalledExactlyOnceWith('tags', ['gone'])
})

it('hands the focus back to the filter once its last chip is gone', async () => {
  await render(['agent'], [])
  await click(host.querySelector('[data-slot="filter-value"]')!)
  expect(onFilterChange).toHaveBeenCalledExactlyOnceWith('type', [])
  await render([], [])
  expect(host.querySelector('.filter-values[inert]')).not.toBeNull()
  expect(document.activeElement).toBe(
    host.querySelector('[data-filter-key="type"]'),
  )
})

it('offers the same choices in one sheet on a phone', async () => {
  await render([], ['ops'])
  const more = host.querySelector<HTMLButtonElement>(
    '[data-slot="filter-toolbar-more"]',
  )!
  expect(more.getAttribute('aria-label')).toBe('Filters, 1 selected')
  await click(more)
  expect(
    [...document.querySelectorAll('[role=dialog] legend')].map(
      (legend) => legend.textContent,
    ),
  ).toEqual(['Type', 'Tags', 'Sort', 'View'])
  await click(byText('Pipeline'))
  expect(onFilterChange).toHaveBeenLastCalledWith('type', ['pipeline'])
  await click(byText('hr'))
  expect(onFilterChange).toHaveBeenLastCalledWith('tags', ['ops', 'hr'])
  await click(byText('Name'))
  expect(onSort).toHaveBeenCalledExactlyOnceWith('name')
  await click(byText('List view'))
  expect(onView).toHaveBeenCalledExactlyOnceWith('list')
  await click(byText('Clear filters'))
  expect(onClearFilters).toHaveBeenCalledOnce()
  // The cleared button is disabled next and could not keep the focus.
  expect(document.activeElement).toBe(byText('Show 4 results'))
})
