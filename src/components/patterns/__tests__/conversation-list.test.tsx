import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  ConversationList,
  type ConversationListAction,
} from '../conversation-list'

let root: Root
let host: HTMLDivElement
const select = vi.fn()
const create = vi.fn()
const save = vi.fn()
const discard = vi.fn()
const remove = vi.fn()
const actions: ConversationListAction[] = [
  { key: 'delete', label: 'Delete', danger: true, onSelect: remove },
]
const items = [
  { key: 'a', label: 'First', group: 'today' },
  { key: 'b', label: 'Second', group: 'today' },
  { key: 'c', label: 'Third', group: 'earlier' },
]
const render = (failed: Record<string, string> = {}) =>
  act(async () =>
    root.render(
      <ConversationList
        activeKey="b"
        onSelect={select}
        creation={{ label: 'New chat', onClick: create }}
        groupLabel={(group) => `Group ${group}`}
        actionsLabel={(item) => `Actions for ${item.label}`}
        rename={{
          label: 'Rename',
          fieldLabel: (item) => `New name for ${item.label}`,
          onSave: save,
          failed,
          failedLabel: 'Not saved',
          onDiscard: discard,
        }}
        actions={actions}
        items={items}
      />,
    ),
  )
const row = (label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('[data-conversation]')].find(
    (item) => item.textContent === label,
  )!
const menuButton = (label: string) =>
  host.querySelector<HTMLButtonElement>(
    `button[aria-label="Actions for ${label}"]`,
  )!
const field = () => host.querySelector<HTMLInputElement>('input')
const choose = async (label: string, action: string) => {
  await act(async () => {
    menuButton(label).focus()
    menuButton(label).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
  })
  await act(async () =>
    [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
      .find((entry) => entry.textContent === action)!
      .click(),
  )
}
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field(), text)
    field()!.dispatchEvent(new Event('input', { bubbles: true }))
  })
const press = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  })
  return act(async () => void field()!.dispatchEvent(event))
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  select.mockReset()
  create.mockReset()
  save.mockReset()
  discard.mockReset()
  remove.mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await render()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('groups conversations under their headings in order and marks the current one', () => {
  expect([...host.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
    'Group today',
    'Group earlier',
  ])
  const current = host.querySelector('[aria-current="true"]')
  expect(current?.textContent).toBe('Second')
})

it('creates and selects conversations', async () => {
  const button = (label: string) =>
    [...host.querySelectorAll('button')].find(
      (item) => item.textContent === label,
    )!
  await act(async () => button('New chat').click())
  await act(async () => button('Third').click())
  expect(create).toHaveBeenCalledOnce()
  expect(select).toHaveBeenCalledWith('c')
})

it('hands a conversation to the menu’s action with the button it came from', async () => {
  const trigger = menuButton('First')
  await choose('First', 'Delete')
  expect(remove).toHaveBeenCalledExactlyOnceWith(items[0], trigger)
  expect(select).not.toHaveBeenCalled()
})

it('renames in the row: Enter saves and gives the keyboard back to it', async () => {
  await choose('First', 'Rename')
  expect(field()!.getAttribute('aria-label')).toBe('New name for First')
  expect(document.activeElement).toBe(field())
  expect(field()!.selectionEnd).toBe('First'.length)
  await type('  Trip to Oslo ')
  await press('Enter')
  // Enter removes the field, and that must not save it a second time.
  expect(save).toHaveBeenCalledExactlyOnceWith(items[0], 'Trip to Oslo')
  expect(field()).toBeNull()
  expect(document.activeElement).toBe(row('First'))
  expect(select).not.toHaveBeenCalled()
})

it('saves on leaving the field, and gives up on Escape without closing the panel', async () => {
  await choose('First', 'Rename')
  await type('Left')
  await act(async () => row('Third').focus())
  expect(save).toHaveBeenCalledExactlyOnceWith(items[0], 'Left')
  expect(document.activeElement).toBe(row('Third'))

  const escaped = vi.fn()
  document.addEventListener('keydown', escaped)
  await choose('Second', 'Rename')
  await type('Dropped')
  escaped.mockClear()
  await press('Escape')
  document.removeEventListener('keydown', escaped)
  expect(escaped).not.toHaveBeenCalled()
  expect(save).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(row('Second'))
})

it('neither saves nor gives up while an input method composes', async () => {
  await choose('First', 'Rename')
  await type('di yi')
  await press('Enter', { isComposing: true })
  await press('Escape', { isComposing: true })
  expect(field()!.value).toBe('di yi')
  expect(save).not.toHaveBeenCalled()
})

it('keeps the old name for an empty or unchanged one', async () => {
  await choose('First', 'Rename')
  await press('Enter')
  await choose('First', 'Rename')
  await type('   ')
  await press('Enter')
  expect(save).not.toHaveBeenCalled()
  expect(row('First')).toBeTruthy()
})

it('opens a row again with the name that could not be saved', async () => {
  row('Third').focus()
  await render({ a: 'Trip to Oslo' })
  expect(field()!.value).toBe('Trip to Oslo')
  expect(field()!.getAttribute('aria-invalid')).toBe('true')
  expect(host.textContent).toContain('Not saved')
  // The reader went on elsewhere, and stays there.
  expect(document.activeElement).toBe(row('Third'))

  // Passing through does not send the same name again by itself.
  await act(async () => field()!.focus())
  await act(async () => row('Third').focus())
  expect(save).not.toHaveBeenCalled()
  expect(field()!.value).toBe('Trip to Oslo')

  await act(async () => field()!.focus())
  await press('Enter')
  expect(save).toHaveBeenCalledExactlyOnceWith(items[0], 'Trip to Oslo')

  // It fails again, and the reader settles for the old name.
  await render()
  await render({ a: 'Trip to Oslo' })
  await press('Escape')
  expect(discard).toHaveBeenCalledExactlyOnceWith('a')
})
