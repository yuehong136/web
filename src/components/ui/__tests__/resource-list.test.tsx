import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { ResourceListHeader, ResourceListRow } from '../resource-list'
import { installFloatingDom } from './helpers/floating-dom'
import { byRole, createReactHarness, press } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
let restore: () => void

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restore = installFloatingDom()
  await setProductLanguage('en-US')
})

afterEach(async () => {
  document.getSelection()?.removeAllRanges()
  await cleanup()
  restore()
  vi.unstubAllGlobals()
})

async function mount() {
  const open = vi.fn()
  const edit = vi.fn()
  const submit = vi.fn()
  function Surface() {
    const [selected, setSelected] = useState(false)
    const toggle = () => setSelected((current) => !current)
    return (
      <form onSubmit={submit} tabIndex={-1}>
        <ResourceListHeader
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'menu', label: 'Actions' },
          ]}
          allSelected={selected}
          onSelectAll={toggle}
        />
        <ResourceListRow
          name="Research"
          avatar={<span>R</span>}
          selected={selected}
          onSelect={toggle}
          onClick={open}
          actions={[{ key: 'edit', label: 'Edit', icon: null, onClick: edit }]}
        >
          <span id="record-id">Record 12</span>
          <a href="#details">Details</a>
          <span data-stop-propagation>Separate</span>
        </ResourceListRow>
      </form>
    )
  }
  await render(<Surface />)
  return { open, edit, submit }
}

it('keeps the keyboard action, selection and menu separate in a form', async () => {
  const { open, edit, submit } = await mount()
  const name = document.querySelector<HTMLButtonElement>('h3 button')!
  expect(name.type).toBe('button')
  expect(name.textContent).toBe('Research')
  expect(document.querySelector('button button, button a')).toBeNull()
  await act(async () => name.focus())
  await press('Enter')
  expect(open).toHaveBeenCalledOnce()
  const [all, row] = byRole('checkbox')
  expect(all.getAttribute('aria-label')).toBe('Select all rows on this page')
  expect(row.getAttribute('aria-label')).toBe('Select Research')
  await act(async () => row.click())
  expect(row.getAttribute('aria-checked')).toBe('true')
  await act(async () => all.click())
  expect(row.getAttribute('aria-checked')).toBe('false')
  const more = document.querySelector<HTMLButtonElement>(
    'button[aria-haspopup="menu"]',
  )!
  expect(more.getAttribute('aria-describedby')).toBe(name.id)
  await act(async () => more.focus())
  await press('Enter')
  await vi.waitFor(() => expect(byRole('menuitem')).toHaveLength(1))
  await press('Enter', byRole('menuitem')[0])
  expect(edit).toHaveBeenCalledOnce()
  expect(open).toHaveBeenCalledOnce()
  expect(submit).not.toHaveBeenCalled()
})

it('opens from a plain cell but leaves links, marked cells, context menus and text selection alone', async () => {
  const { open } = await mount()
  const cell = document.getElementById('record-id')!
  await act(async () => cell.click())
  expect(open).toHaveBeenCalledOnce()
  await act(async () => document.querySelector('a')!.click())
  await act(async () =>
    document.querySelector<HTMLElement>('[data-stop-propagation]')!.click(),
  )
  const menu = new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
    button: 2,
  })
  expect(cell.dispatchEvent(menu)).toBe(true)
  const range = document.createRange()
  range.selectNodeContents(cell)
  document.getSelection()!.addRange(range)
  await act(async () => cell.click())
  expect(document.getSelection()?.toString()).toBe('Record 12')
  expect(open).toHaveBeenCalledOnce()
})
