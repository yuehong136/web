import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { PageTitleBar } from '../page-title-bar'
import { byLabel, click, menuItem, mount } from './collection-test-utils'

let view: ReturnType<typeof mount>

beforeEach(async () => {
  await changeLanguage('en-US')
  view = mount()
})
afterEach(() => view.unmount())

const names = () =>
  [...view.container.querySelectorAll('button')].map(
    (node) => node.getAttribute('aria-label') ?? node.textContent,
  )

it('keeps seldom used actions in one menu before the primary action', async () => {
  const remove = vi.fn()
  const keep = vi.fn()
  await view.render(
    <PageTitleBar
      title="hero"
      actions={[
        { key: 'new', label: 'Set active', primary: true },
        { key: 'info', label: 'Details' },
        { key: 'delete', label: 'Delete', more: true, onSelect: remove },
        {
          key: 'keep',
          label: 'Archive',
          more: true,
          disabled: true,
          hint: 'In use',
          onSelect: keep,
        },
      ]}
    />,
  )
  expect(names()).toEqual(['Details', 'More actions', 'Set active'])
  const more = byLabel(view.container, 'More actions')!
  await click(more)
  const archive = [...document.querySelectorAll('[role="menuitem"]')].find(
    (item) => item.textContent?.startsWith('Archive'),
  )!
  expect(archive.textContent).toContain('In use')
  await click(archive)
  expect(keep).not.toHaveBeenCalled()
  await click(menuItem('Delete')!)
  // Focus goes back to the menu button when the dialog it opens is closed.
  expect(remove.mock.lastCall![0]).toBe(more)
})

it('shows actions side by side when none asks for the menu', async () => {
  await view.render(
    <PageTitleBar
      title="hero"
      actions={[
        { key: 'new', label: 'Create', primary: true },
        { key: 'info', label: 'Details' },
      ]}
    />,
  )
  expect(names()).toEqual(['Create', 'Details'])
})
