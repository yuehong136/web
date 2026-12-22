// @vitest-environment jsdom
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppShell } from '../app-shell'
import {
  ManagedSecondaryNavigation,
  useWorkbenchNavigation,
} from '../workbench-navigation'
import { useUIStore } from '@/stores'
import { changeLanguage } from '@/locales/i18n'

vi.mock('../sidebar-utilities', () => ({
  SidebarUtilities: () => <button>Account</button>,
}))
vi.mock('../SidebarConversations', () => ({ SidebarConversations: () => null }))

let container: HTMLDivElement
let root: Root
let width: number
let readerRenders: number
let panelRenders: number
let registeredTitle: string | undefined

/** Stands for the shell: any component that reads its navigation context. */
function NavigationReader() {
  const title = useWorkbenchNavigation()?.definition?.title
  React.useEffect(() => {
    readerRenders += 1
    registeredTitle = title
  })
  return null
}

function Topics({ label, onPick }: { label: string; onPick: () => void }) {
  React.useEffect(() => {
    panelRenders += 1
  })
  return (
    <nav aria-label="Topics">
      <button onClick={onPick}>{label}</button>
    </nav>
  )
}

/** `inline` builds the panel in the page, as the Explore sidebar does. */
function Page({ inline = false, topic }: { inline?: boolean; topic?: string }) {
  const [renders, renderAgain] = React.useReducer(
    (count: number) => count + 1,
    0,
  )
  const [selected, setLabel] = React.useState('First topic')
  const label = topic ?? selected
  const [title, setTitle] = React.useState('Explore')
  const [picked, setPicked] = React.useState('nothing')
  const pick = React.useCallback(() => setPicked('the panel'), [])
  return (
    <>
      <ManagedSecondaryNavigation
        section="explore"
        title={title}
        fallbackClassName="w-72"
      >
        {inline ? (
          <nav aria-label="Topics">
            <button onClick={() => setPicked(`render ${renders}`)}>
              {label}
            </button>
          </nav>
        ) : (
          <Topics label={label} onPick={pick} />
        )}
      </ManagedSecondaryNavigation>
      <output>{picked}</output>
      <button onClick={renderAgain}>Render the page again</button>
      <button onClick={() => setLabel('Second topic')}>Change the topic</button>
      <button onClick={() => setTitle('Discover')}>Change the title</button>
    </>
  )
}

const render = (page: React.ReactNode, path = '/explore') =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <AppShell>
          <NavigationReader />
          {page}
        </AppShell>
      </MemoryRouter>,
    ),
  )
const click = (element: HTMLElement) => act(async () => element.click())
const pageButton = (name: string) =>
  Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      '[data-main-task-area] button',
    ),
  ).find((element) => element.textContent === name)!
const topics = (within: ParentNode = container) =>
  within.querySelector<HTMLElement>('nav[aria-label="Topics"]')
const docked = () =>
  container.querySelector<HTMLElement>('[data-secondary-panel]')!

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  width = 1280
  readerRenders = 0
  panelRenders = 0
  registeredTitle = undefined
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: width >= (query === '(min-width: 64rem)' ? 1024 : 768),
    }),
  )
  useUIStore.setState({ sidebarCollapsed: false })
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('leaves readers of the shell navigation alone when the page renders again, and still shows what the page changed', async () => {
  await render(<Page inline />)
  expect(topics(docked())?.textContent).toBe('First topic')
  const settled = readerRenders
  for (let index = 0; index < 3; index += 1)
    await click(pageButton('Render the page again'))
  expect(readerRenders).toBe(settled)
  // The handler from the latest page render is the one the panel calls.
  await click(topics(docked())!.querySelector('button')!)
  expect(container.querySelector('output')?.textContent).toBe('render 3')
  await click(pageButton('Change the topic'))
  expect(topics(docked())?.textContent).toBe('Second topic')
  expect(container.querySelectorAll('nav[aria-label="Topics"]')).toHaveLength(1)
  expect(readerRenders).toBe(settled)
})

it('does not draw the panel again while the page hands over one element with the same props', async () => {
  await render(<Page />)
  expect(topics(docked())?.textContent).toBe('First topic')
  const settled = { reader: readerRenders, panel: panelRenders }
  for (let index = 0; index < 3; index += 1)
    await click(pageButton('Render the page again'))
  expect({ reader: readerRenders, panel: panelRenders }).toEqual(settled)
  await click(pageButton('Change the topic'))
  expect(topics(docked())?.textContent).toBe('Second topic')
  expect(panelRenders).toBe(settled.panel + 1)
  expect(readerRenders).toBe(settled.reader)
  await click(topics(docked())!.querySelector('button')!)
  expect(container.querySelector('output')?.textContent).toBe('the panel')
})

it('registers again when the title changes and clears the registration with the page', async () => {
  await render(<Page />)
  expect(registeredTitle).toBe('Explore')
  const settled = readerRenders
  await click(pageButton('Change the title'))
  expect(registeredTitle).toBe('Discover')
  expect(readerRenders).toBeGreaterThan(settled)
  expect(topics(docked())?.textContent).toBe('First topic')
  await render(null)
  expect(registeredTitle).toBeUndefined()
  expect(topics(document)).toBeNull()
})

it('keeps the panel current in the rail preview while the secondary panel is collapsed', async () => {
  useUIStore.setState({ sidebarCollapsed: true })
  await render(<Page inline />)
  expect(topics(document)).toBeNull()
  const link = container.querySelector<HTMLAnchorElement>(
    '[data-primary-navigation] a[href="/explore"]',
  )!
  link.focus()
  await act(async () =>
    link.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    ),
  )
  const preview = document.querySelector<HTMLElement>(
    '[role="dialog"][data-navigation-flyout]',
  )!
  expect(topics(preview)?.textContent).toBe('First topic')
  // Refresh the page data while the same preview stays open. A click on a
  // page button is an outside press, even when dispatched by a screen reader.
  await render(<Page inline topic="Second topic" />)
  expect(link.getAttribute('aria-expanded')).toBe('true')
  expect(preview.isConnected).toBe(true)
  expect(topics(preview)?.textContent).toBe('Second topic')
  await click(pageButton('Change the title'))
  expect(link.getAttribute('aria-expanded')).toBe('false')
  expect(registeredTitle).toBe('Discover')
})

it('keeps the panel current in the mobile drawer', async () => {
  width = 390
  await render(<Page inline />)
  expect(topics(document)).toBeNull()
  await click(
    container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open navigation"]',
    )!,
  )
  await act(async () => vi.dynamicImportSettled())
  const drawer = document.querySelector<HTMLElement>('[role="dialog"]')!
  expect(topics(drawer)?.textContent).toBe('First topic')
  await click(pageButton('Change the topic'))
  expect(topics(drawer)?.textContent).toBe('Second topic')
})

it('draws the panel in place where no shell manages navigation', async () => {
  await act(async () =>
    root.render(
      <ManagedSecondaryNavigation
        section="explore"
        title="Explore"
        fallbackClassName="w-72"
      >
        <Topics label="First topic" onPick={() => {}} />
      </ManagedSecondaryNavigation>,
    ),
  )
  expect(topics()?.parentElement?.className).toBe('w-72')
})

it.each(['/creative', '/creative/project?branch=main'])(
  'keeps the Studio entry current only in its own section on %s',
  async (path) => {
    await render(null, path)
    const current = docked().querySelectorAll('a[aria-current="page"]')
    expect(current).toHaveLength(1)
    expect(current[0].getAttribute('href')).toBe('/creative')
  },
)
