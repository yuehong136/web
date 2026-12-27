import { act, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Button } from '@/components/ui/button'
import { changeLanguage } from '@/locales/i18n'
import { DataTable } from '../data-table'
import { FilterBar } from '../filter-bar'
import type { HeaderActionsValue } from '../header-actions'
import { PageHeader } from '../page-header'
import { PageTitleBar } from '../page-title-bar'
import { ToolbarRow } from '../toolbar-row'
import { byLabel, click, menuItem, mount } from './collection-test-utils'

let view: ReturnType<typeof mount>
let clipped = false

beforeEach(async () => {
  clipped = false
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === '(width < 48rem)' }),
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private report: (entries: unknown[]) => void) {}
      observe() {
        this.report([])
      }
      unobserve() {}
      disconnect() {}
    },
  )
  // Stands in for a title that is wider than the room it has.
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return clipped && this.hasAttribute('data-title-text') ? 500 : 0
    },
  )
  await changeLanguage('en-US')
  view = mount()
})
afterEach(async () => {
  await view.unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const more = () => byLabel(view.container, 'More actions')!
const buttonNames = () =>
  [...view.container.querySelectorAll('button, a')].map(
    (node) => node.getAttribute('aria-label') ?? node.textContent,
  )
const itemByText = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find(
    (node) => node.textContent?.includes(text),
  )!
const Path = () => <output data-path>{useLocation().pathname}</output>

const head = (actions: HeaderActionsValue, extra: ReactNode = null) => (
  <>
    <PageTitleBar
      title="Documents"
      crumbs={[{ label: 'Handbook', to: '/knowledge' }]}
      actions={actions}
    />
    {extra}
  </>
)

it('shows back, the title and the primary action, and puts the rest in one menu', async () => {
  const sync = vi.fn()
  const create = vi.fn()
  await view.render(
    head(
      [
        { key: 'sync', label: 'Sync now', onSelect: sync },
        { key: 'logs', label: 'Logs', to: '/logs' },
        false,
        { key: 'new', label: 'Add documents', primary: true, onSelect: create },
      ],
      <Path />,
    ),
  )
  expect(buttonNames()).toEqual([
    'Back to Handbook',
    'Add documents',
    'More actions',
  ])
  await click(view.container.querySelectorAll('button')[0])
  expect(create).toHaveBeenCalledOnce()

  await click(more())
  await click(itemByText('Sync now'))
  // The menu is gone by the time a dialog opens; focus returns to its button.
  expect(sync.mock.lastCall![0]).toBe(more())
  await click(more())
  await click(itemByText('Logs'))
  expect(view.container.querySelector('[data-path]')?.textContent).toBe('/logs')
})

it('keeps the reason and the progress of an action that cannot run', async () => {
  const run = vi.fn()
  await view.render(
    head([
      {
        key: 'export',
        label: 'Export',
        disabled: true,
        hint: 'Nothing to export yet',
        onSelect: run,
      },
      { key: 'scan', label: 'Scan', pending: true, onSelect: run },
      { key: 'pin', label: 'Pinned', pressed: true, onSelect: run },
      { key: 'save', label: 'Save', primary: true, pending: true },
    ]),
  )
  const save = [...view.container.querySelectorAll('button')].find((node) =>
    node.textContent?.includes('Save'),
  )!
  expect(save.disabled || save.getAttribute('aria-disabled')).toBeTruthy()
  await click(more())
  expect(itemByText('Export').textContent).toContain('Nothing to export yet')
  expect(itemByText('Export').getAttribute('aria-disabled')).toBe('true')
  expect(itemByText('Scan').getAttribute('aria-busy')).toBe('true')
  expect(itemByText('Pinned').getAttribute('aria-checked')).toBe('true')
  await click(itemByText('Export'))
  await click(itemByText('Scan'))
  expect(run).not.toHaveBeenCalled()
})

it('submits the form an action belongs to from the menu', async () => {
  const submit = vi.fn((event: SubmitEvent) => event.preventDefault())
  await view.render(
    head(
      [
        { key: 'save', label: 'Save', form: 'settings' },
        { key: 'test', label: 'Test', primary: true },
      ],
      <form id="settings" />,
    ),
  )
  view.container.querySelector('form')!.addEventListener('submit', submit)
  await click(more())
  await click(itemByText('Save'))
  expect(submit).toHaveBeenCalledOnce()
})

it('folds plain buttons too, the last one being the primary action', async () => {
  const refresh = vi.fn()
  await view.render(
    head(
      <>
        <Button onClick={refresh}>Refresh</Button>
        <Button>New agent</Button>
      </>,
    ),
  )
  expect(buttonNames()).toEqual([
    'Back to Handbook',
    'New agent',
    'More actions',
  ])
  await click(more())
  await click(menuItem('Refresh')!)
  expect(refresh).toHaveBeenCalledOnce()
})

it('leaves content that is not a list of actions as it is', async () => {
  await view.render(head(<ol aria-label="Steps" />))
  expect(byLabel(view.container, 'Steps')).not.toBeNull()
  expect(view.container.querySelector('nav')).not.toBeNull()
})

it('opens a title that is cut short, with what it belongs to', async () => {
  clipped = true
  await view.render(
    <PageTitleBar title="A very long name" crumbs={[{ label: 'Handbook' }]} />,
  )
  const title = view.container.querySelector<HTMLElement>('h1 button')!
  expect(title.textContent).toBe('A very long name')
  await click(title)
  expect(document.querySelector('[role="dialog"]')?.textContent).toBe(
    'HandbookA very long name',
  )
})

it('keeps a title that fits as plain text', async () => {
  await view.render(<PageTitleBar title="Short" />)
  expect(view.container.querySelector('h1 button')).toBeNull()
  expect(view.container.querySelector('h1')?.textContent).toBe('Short')
})

it('announces the save state above the title of a page header', async () => {
  const back = vi.fn()
  await view.render(
    <PageHeader
      title="Editor"
      status="Unsaved changes"
      back={{ label: 'Back to apps', onSelect: back }}
      actions={[{ key: 'publish', label: 'Publish', primary: true }]}
    />,
  )
  // The title does not wait for the code of the rest of the row.
  expect(view.container.querySelector('h1')?.textContent).toBe('Editor')
  await act(() => vi.dynamicImportSettled())
  expect(view.container.querySelector('output')?.textContent).toBe(
    'Unsaved changes',
  )
  expect(buttonNames()).toEqual(['Back to apps', 'Publish'])
  await click(byLabel(view.container, 'Back to apps')!)
  expect(back).toHaveBeenCalledOnce()
})

it('puts search, sort and view on one row and the chips on the next', async () => {
  await view.render(
    <FilterBar
      leading={<span>Files</span>}
      search={{ value: '', onChange: vi.fn(), placeholder: 'Search' }}
      filters={[{ key: 'status', label: 'Status', value: [], options: [] }]}
      sort={{
        value: 'new',
        onChange: vi.fn(),
        options: [{ value: 'new', label: 'Newest first' }],
      }}
      view={{ value: 'list', onChange: vi.fn() }}
    />,
  )
  const row = view.container.querySelector('[data-slot="toolbar-row"]')!
  expect(row.textContent).toBe('FilesStatus')
  const sort = byLabel(view.container, 'Sort: Newest first')
  expect(sort).not.toBeNull()
  expect(row.contains(sort)).toBe(false)
})

it.each([
  ['a phone', true, ['Refresh', 'Status']],
  ['a wide screen', false, ['Status', 'Refresh']],
])('tabs through a toolbar as it is seen on %s', async (_, phone, order) => {
  if (!phone)
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: false }),
    )
  await view.render(
    <ToolbarRow after={<button type="button">Refresh</button>}>
      <button type="button">Status</button>
    </ToolbarRow>,
  )
  expect(buttonNames()).toEqual(order)
})

interface Run {
  id: string
  name: string
}
const runs: Run[] = [
  { id: 'a', name: 'a.pdf' },
  { id: 'b', name: 'b.docx' },
]

function Runs({ onOpen }: { onOpen: (run: Run) => void }) {
  const [selected, setSelected] = useState<string[]>([])
  const opened = useRef(0)
  return (
    <DataTable
      label="Runs"
      columns={[{ key: 'name', header: 'Name', cell: (run) => run.name }]}
      rows={runs}
      getRowId={(run) => run.id}
      activeRowId="b"
      selection={{
        selectedIds: selected,
        onSelectedIdsChange: setSelected,
        rowLabel: (run) => `Select ${run.name}`,
      }}
      rowActions={(run) => <button type="button">Retry {run.name}</button>}
      onRowClick={(run) => {
        opened.current += 1
        onOpen(run)
      }}
      record={(run) => ({
        title: run.name,
        status: <span>Failed</span>,
        facts: [
          { key: 'time', label: 'Started', value: '10:24' },
          false,
          { key: 'duration', label: 'Duration', value: '3 s' },
        ],
      })}
    />
  )
}

it('turns table rows into list items that open, select and act as before', async () => {
  const onOpen = vi.fn()
  await view.render(<Runs onOpen={onOpen} />)
  expect(view.container.querySelector('table')).toBeNull()
  const list = view.container.querySelector('ul[aria-label="Runs"]')!
  const [first, second] = list.querySelectorAll('li')
  // Labels are read out with the values; the separator is not.
  expect(first.querySelector('p')?.textContent).toBe(
    'Started 10:24 · Duration 3 s',
  )
  expect(first.querySelector('p [aria-hidden]')?.textContent).toBe(' · ')
  expect(second.getAttribute('aria-current')).toBe('true')

  await click(
    [...first.querySelectorAll('button')].find(
      (node) => node.textContent === 'a.pdf',
    )!,
  )
  expect(onOpen).toHaveBeenCalledWith(runs[0])
  await click(byLabel(first, 'Select a.pdf')!)
  expect(first.dataset.state).toBe('selected')
  await click(
    [...first.querySelectorAll('button')].find(
      (node) => node.textContent === 'Retry a.pdf',
    )!,
  )
  expect(onOpen).toHaveBeenCalledOnce()

  // The words beside the page checkbox name it and tick it too.
  const all = view.container.querySelector('label')!
  expect(all.textContent).toBe('Select all rows on this page')
  await click(all)
  expect(list.querySelectorAll('[data-state="selected"]')).toHaveLength(2)
})
