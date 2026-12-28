import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, Outlet } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppShell } from '../app-shell'
import { WorkbenchBar } from '../workbench-header'
import { useRegisterSecondaryNavigation } from '../workbench-navigation'
import {
  CollectionTemplate,
  DetailTemplate,
  SettingsTemplate,
} from '@/components/page-templates'
import { PageHeader } from '@/components/patterns/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useUIStore } from '@/stores'
import { changeLanguage } from '@/locales/i18n'

vi.mock('../sidebar-utilities', () => ({
  SidebarUtilities: () => <button>Account</button>,
}))
vi.mock('../SidebarConversations', () => ({ SidebarConversations: () => null }))

let width = 1280
let container: HTMLDivElement
let root: Root
let placed: HTMLElement | null
let hiddenWhenPlaced: boolean
const leave = vi.fn()

const Knowledge = () => (
  <CollectionTemplate
    title="Knowledge bases"
    count={6}
    countLabel="Knowledge bases: 6"
    stats={<span>2 parsing</span>}
    actions={<Button>New knowledge base</Button>}
    filterBar={<div>filters</div>}
  >
    <ul aria-label="Rows">
      <li>Alpha</li>
    </ul>
  </CollectionTemplate>
)

const Documents = () => (
  <DetailTemplate
    title="Documents"
    crumbs={[{ label: 'Handbook', to: '/knowledge' }]}
    actions={<Button>Add documents</Button>}
  >
    <CollectionTemplate title="Chunks" actions={<button>Filter</button>}>
      <p>Chunk rows</p>
    </CollectionTemplate>
  </DetailTemplate>
)

const RouteHeader = () => {
  const definition = React.useMemo(
    () => ({
      section: 'settings' as const,
      title: 'Settings',
      groups: [],
      header: <h1>Models</h1>,
    }),
    [],
  )
  useRegisterSecondaryNavigation(definition)
  return (
    <SettingsTemplate
      title="Default models"
      description="Used by new chats."
      actions={<button type="button">Save</button>}
    >
      <p>Rows</p>
    </SettingsTemplate>
  )
}

const DialogTemplate = () => (
  <Dialog open onOpenChange={() => {}}>
    <DialogContent>
      <CollectionTemplate title="Picker">
        <p>Choices</p>
      </CollectionTemplate>
    </DialogContent>
  </Dialog>
)

async function render(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <AppShell>
            <Outlet />
          </AppShell>
        ),
        children: [
          { path: 'knowledge', element: <Knowledge /> },
          {
            path: 'skills',
            element: (
              <CollectionTemplate
                title="Character registration"
                description="Only available when signed in. Compare this version with the reference kit."
                crumbs={[{ label: 'Skills', to: '/skills' }]}
              >
                Guide
              </CollectionTemplate>
            ),
          },
          { path: 'knowledge/docs', element: <Documents /> },
          { path: 'agents', element: <p>Agents page</p> },
          {
            path: 'share',
            element: (
              <PageHeader
                title="Share agent"
                context="Agents"
                description="Anyone with the link can chat."
                actions={[
                  {
                    key: 'back',
                    label: 'Back to agents',
                    back: true,
                    to: '/agents',
                  },
                  { key: 'copy', label: 'Copy link', primary: true },
                ]}
              />
            ),
          },
          {
            path: 'builder',
            element: (
              <PageHeader
                title={<button>Rename</button>}
                back={{ label: 'Back', onSelect: leave }}
                actions={<span>Free-form</span>}
              />
            ),
          },
          {
            path: 'nested',
            element: (
              <DetailTemplate title="Outer">
                <PageHeader title="Inner" />
              </DetailTemplate>
            ),
          },
          {
            path: 'editor',
            element: (
              <>
                <WorkbenchBar
                  data-canvas-keys=""
                  ref={(bar) => {
                    placed = bar
                    if (bar) hiddenWhenPlaced = !!bar.closest('.hidden')
                  }}
                >
                  <h1>Flow</h1>
                </WorkbenchBar>
                <p>Canvas</p>
              </>
            ),
          },
          { path: 'settings/models', element: <RouteHeader /> },
          { path: 'tools', element: <DialogTemplate /> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  return router
}

const names = (element: Element) =>
  [...element.querySelectorAll('button')]
    .filter((button) => !button.className.includes('md:hidden'))
    .map((button) => button.getAttribute('aria-label') ?? button.textContent)
const header = () =>
  container.querySelector<HTMLElement>('[data-main-task-area]')!
    .previousElementSibling as HTMLElement

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  width = 1280
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches:
        query === '(min-width: 48rem)'
          ? width >= 768
          : query === '(min-width: 64rem)'
            ? width >= 1024
            : query === '(width < 48rem)' && width < 768,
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

it('moves a collection title, count, stats and actions into the card header', async () => {
  await render('/knowledge')
  const bar = header()
  expect(bar.tagName).toBe('HEADER')
  expect(bar.querySelector('h1')?.textContent).toBe('Knowledge bases')
  expect(bar.querySelector('.sr-only')?.textContent).toBe('Knowledge bases: 6')
  expect(bar.textContent).toContain('2 parsing')
  expect(bar.textContent).toContain('New knowledge base')
  // The section label gives way, and the template keeps no second title row.
  expect(bar.querySelectorAll('p')).toHaveLength(0)
  const template = container.querySelector('[data-slot="collection-template"]')!
  expect(template.querySelector('header, h1')).toBeNull()
  expect(template.textContent).toContain('filters')
  expect(container.querySelectorAll('h1')).toHaveLength(1)
})

it('falls back to the section label when no template registers, and restores it on unmount', async () => {
  const router = await render('/agents')
  expect(header().querySelector('h1')).toBeNull()
  expect(header().querySelector('p')?.textContent).toBe('Agents')
  await act(async () => router.navigate('/knowledge'))
  expect(header().querySelector('p')).toBeNull()
  await act(async () => router.navigate('/agents'))
  expect(header().querySelector('p')?.textContent).toBe('Agents')
  expect(
    header().querySelector('[data-workbench-title]')?.childElementCount,
  ).toBe(0)
})

it('lets only the outermost template own the header; nested titles stay inline', async () => {
  await render('/knowledge/docs')
  const bar = header()
  expect(bar.querySelector('h1')?.textContent).toBe('Documents')
  expect(bar.querySelector('nav a[href="/knowledge"]')?.textContent).toBe(
    'Handbook',
  )
  expect(bar.textContent).toContain('Add documents')
  expect(bar.textContent).not.toContain('Chunks')
  const inner = container.querySelector('[data-slot="collection-template"]')!
  expect(inner.querySelector('header h1')?.textContent).toBe('Chunks')
})

it('keeps the route header for settings and moves only the template actions', async () => {
  await render('/settings/models')
  const bar = header()
  expect(bar.querySelector('h1')?.textContent).toBe('Models')
  expect(bar.querySelector('[data-workbench-actions]')?.textContent).toBe(
    'Save',
  )
  const column = container.querySelector('[data-slot="settings-template"]')!
  expect(column.querySelector('h2')?.textContent).toBe('Default models')
  expect(column.textContent).toContain('Used by new chats.')
  expect(column.textContent).not.toContain('Save')
})

it('renders a template inside a dialog with its own title row', async () => {
  await render('/tools')
  expect(header().querySelector('h1')).toBeNull()
  expect(
    document.querySelector('dialog [data-slot="page-title-bar"] h1')
      ?.textContent,
  ).toBe('Picker')
})

it('keeps the name and breadcrumb ahead of a long plain description in the shared header', async () => {
  await render('/skills')
  const bar = header()
  expect(bar.querySelector('h1')?.textContent).toBe('Character registration')
  expect(bar.querySelector('nav a')?.textContent).toBe('Skills')
  const detail = bar.querySelector<HTMLElement>(
    '[data-slot="page-title-subline"]',
  )!
  expect(detail.classList.contains('flex-1')).toBe(true)
  expect(detail.title).toContain('reference kit')
})

it('shows the menu button and the page title in the mobile header', async () => {
  width = 390
  await render('/knowledge')
  const bar = header()
  expect(
    bar.querySelector('button[aria-label="Open navigation"]'),
  ).not.toBeNull()
  expect(bar.querySelector('h1')?.textContent).toBe('Knowledge bases')
  expect(bar.querySelector('[data-slot="page-title-subline"]')).toBeNull()
})

it('gives a phone header the way up instead of the breadcrumb', async () => {
  width = 390
  await render('/knowledge/docs')
  const bar = header()
  const back = bar.querySelector('a[aria-label="Back to Handbook"]')!
  expect(back.getAttribute('href')).toBe('/knowledge')
  expect(bar.querySelector('h1')?.textContent).toBe('Documents')
})

it('makes the head of a page without a template the bar itself, at every width', async () => {
  await render('/share')
  const bar = header()
  expect(bar.querySelector('h1')?.textContent).toBe('Share agent')
  expect(bar.querySelector('nav a[href="/agents"]')?.textContent).toBe('Agents')
  // The crumb is the way up, so no action says it again.
  expect(names(bar)).toEqual(['Collapse secondary navigation', 'Copy link'])
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  const page = container.querySelector('[data-main-task-area]')!
  expect(page.textContent).toBe('Anyone with the link can chat.')

  await act(async () => root.unmount())
  width = 390
  root = createRoot(container)
  await render('/share')
  await act(() => vi.dynamicImportSettled())
  expect(header().querySelector('h1')?.textContent).toBe('Share agent')
  expect(
    header().querySelector('a[aria-label="Back to agents"]')?.className,
  ).toContain('phone-head-back')
  expect(header().textContent).toContain('Copy link')
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(container.querySelector('[data-main-task-area]')?.textContent).toBe(
    'Anyone with the link can chat.',
  )
})

it('puts an arrow before the title where nothing says what a page belongs to', async () => {
  await render('/builder')
  const bar = header()
  const [back] = bar.querySelectorAll<HTMLElement>('[aria-label="Back"]')
  await act(async () => back.click())
  expect(leave).toHaveBeenCalledOnce()
  // Controls inside a title are not cut off with it.
  expect(bar.querySelector('h1 button')?.textContent).toBe('Rename')
  expect(bar.querySelector('h1')!.classList.contains('truncate')).toBe(false)
  expect(bar.textContent).toContain('Free-form')
})

it('keeps a page head in the page inside a template or a dialog', async () => {
  await render('/nested')
  expect(header().querySelector('h1')?.textContent).toBe('Outer')
  expect(
    container.querySelector('[data-main-task-area] header h1')?.textContent,
  ).toBe('Inner')
})

it('gives an editor the whole bar, and takes it back when the editor leaves', async () => {
  const router = await render('/editor')
  const bar = header()
  expect(bar.contains(placed)).toBe(true)
  // It measures itself when it is placed, so it must have its width by then.
  expect(hiddenWhenPlaced).toBe(false)
  expect(bar.querySelector('[data-canvas-keys] h1')?.textContent).toBe('Flow')
  expect(container.querySelector('[data-main-task-area]')?.textContent).toBe(
    'Canvas',
  )
  expect(container.querySelector('[data-main-task-area] header')).toBeNull()
  await act(async () => router.navigate('/agents'))
  expect(placed).toBeNull()
  expect(header().querySelector('p')?.textContent).toBe('Agents')
})
