import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../dropdown-menu'
import { AppTooltipProvider, Tooltip, FormTooltip } from '../tooltip'
import { installFloatingDom } from './helpers/floating-dom'
import { byRole, createReactHarness, press } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
let restoreDom: (() => void) | undefined

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  // Floating menus call layout and pointer-capture APIs jsdom lacks.
  restoreDom = installFloatingDom()
})

afterEach(async () => {
  await cleanup()
  restoreDom?.()
})

test('DropdownMenu opens from the keyboard and dispatches one item click', async () => {
  const onRowClick = vi.fn()
  const onEdit = vi.fn()
  await render(
    // A clickable list row, as in the tables that host these menus.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div onClick={onRowClick}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button">Actions</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
          <DropdownMenuItem disabled>Archive</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>,
  )
  const trigger = document.querySelector<HTMLButtonElement>('button')!
  // A pointerless click (assistive technology) opens the menu, and the click
  // must not activate the row the trigger sits in.
  await act(async () => trigger.click())
  expect(onRowClick).not.toHaveBeenCalled()
  await vi.waitFor(() => expect(byRole('menu')).toHaveLength(1))
  await press('Escape')
  await vi.waitFor(() => expect(byRole('menu')).toHaveLength(0))

  await act(async () => trigger.focus())
  await press('Enter', trigger)
  await vi.waitFor(() => expect(byRole('menu')).toHaveLength(1))
  const [edit, archive] = byRole('menuitem')
  expect(archive.getAttribute('aria-disabled')).toBe('true')
  await act(async () => edit.focus())
  await press('Enter', edit)
  expect(onEdit).toHaveBeenCalledTimes(1)
  await vi.waitFor(() => expect(byRole('menu')).toHaveLength(0))
})

test('Tooltip renders a shortcut and can stay out of the way', async () => {
  await render(
    <>
      <Tooltip content="Collapse" shortcut={['Ctrl', 'B']} asChild>
        <button type="button">Toggle</button>
      </Tooltip>
      <Tooltip content="Hidden" disabled>
        <span>Plain</span>
      </Tooltip>
    </>,
  )
  const button = document.querySelector('button')!
  // asChild: the button itself is the trigger, not a wrapping span.
  expect(button.parentElement?.tagName).toBe('DIV')
  expect(button.hasAttribute('data-popup-open')).toBe(false)
  await act(async () => button.focus())
  await vi.waitFor(() => expect(byRole('tooltip')).toHaveLength(1))
  expect(button.getAttribute('aria-describedby')).toBe(byRole('tooltip')[0].id)
  expect(
    Array.from(document.querySelectorAll('kbd')).map((key) => key.textContent),
  ).toEqual(['Ctrl', 'B'])
  // A disabled tooltip renders its child untouched.
  const plain = Array.from(document.querySelectorAll('span')).find(
    (node) => node.textContent === 'Plain',
  )
  expect(plain?.hasAttribute('data-popup-open')).toBe(false)
})

const hover = (element: Element) =>
  act(async () => {
    element.dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }),
    )
    element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
    element.dispatchEvent(new MouseEvent('mouseenter'))
    element.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 5, clientY: 8 }),
    )
  })
const pair = (
  <>
    <Tooltip content="First" asChild>
      <button type="button">One</button>
    </Tooltip>
    <Tooltip content="Second" asChild>
      <button type="button">Two</button>
    </Tooltip>
  </>
)

test('Tooltips under AppTooltipProvider share one provider', async () => {
  await render(<AppTooltipProvider>{pair}</AppTooltipProvider>)
  const [one, two] = Array.from(document.querySelectorAll('button'))
  await hover(one)
  await vi.waitFor(() => expect(one.hasAttribute('data-popup-open')).toBe(true))
  // One provider knows a tooltip is already showing, so the next opens at once.
  await hover(two)
  expect(two.hasAttribute('data-popup-open')).toBe(true)
})

test('Tooltip outside AppTooltipProvider keeps its own delay', async () => {
  await render(pair)
  const [one, two] = Array.from(document.querySelectorAll('button'))
  await hover(one)
  await vi.waitFor(() => expect(one.hasAttribute('data-popup-open')).toBe(true))
  await hover(two)
  expect(two.hasAttribute('data-popup-open')).toBe(false)
  await vi.waitFor(() => expect(two.hasAttribute('data-popup-open')).toBe(true))
})

test('a portalled tooltip escapes clipping and leaves existing descriptions intact', async () => {
  await render(
    <div data-box="contained">
      <span id="field-hint">Always visible</span>
      <Tooltip content="Portalled" asChild>
        <button type="button" aria-describedby="field-hint">
          Contained
        </button>
      </Tooltip>
    </div>,
  )
  const button = document.querySelector('button')!
  await act(async () => button.focus())
  await vi.waitFor(() => expect(byRole('tooltip')).toHaveLength(1))
  const [card] = byRole('tooltip')
  expect(card.textContent).toBe('Portalled')
  expect(card.closest('[data-box]')).toBeNull()
  expect(button.getAttribute('aria-describedby')).toBe('field-hint ' + card.id)
  await press('Escape', button)
  await vi.waitFor(() => expect(byRole('tooltip')).toHaveLength(0))
  expect(button.getAttribute('aria-describedby')).toBe('field-hint')
  expect(document.activeElement).toBe(button)
})

test('form help opens on keyboard focus and never submits the form', async () => {
  const submitted = vi.fn()
  await render(
    <form onSubmit={submitted}>
      <FormTooltip tooltip="Help text" />
    </form>,
  )
  const target = document.querySelector<HTMLElement>('.cursor-help')!
  expect(target.tabIndex).toBe(0)
  await act(async () => target.focus())
  await vi.waitFor(() =>
    expect(byRole('tooltip')[0]?.textContent).toBe('Help text'),
  )
  await act(async () => target.click())
  expect(submitted).not.toHaveBeenCalled()
})
