import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../dropdown-menu'
import { AppTooltipProvider, Tooltip, TooltipPortalScope } from '../tooltip'
import { installRadixSelectDom } from './helpers/radix-select'
import { byRole, createReactHarness, press } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
let restoreDom: (() => void) | undefined

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  // Radix menus call layout and pointer-capture APIs jsdom lacks.
  restoreDom = installRadixSelectDom()
})

afterEach(async () => {
  await cleanup()
  restoreDom?.()
})

test('DropdownMenu keeps its API on Radix: keyboard opening and item onClick', async () => {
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
  expect(button.getAttribute('data-state')).toBe('closed')
  await act(async () => button.focus())
  // Radix repeats the label for assistive technology, so compare the set.
  await vi.waitFor(() =>
    expect(
      new Set(
        Array.from(document.querySelectorAll('kbd')).map(
          (key) => key.textContent,
        ),
      ),
    ).toEqual(new Set(['Ctrl', 'B'])),
  )
  // A disabled tooltip renders its child untouched.
  const plain = Array.from(document.querySelectorAll('span')).find(
    (node) => node.textContent === 'Plain',
  )
  expect(plain?.hasAttribute('data-state')).toBe(false)
})

const hover = (element: Element) =>
  act(async () => {
    element.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }))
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
  await vi.waitFor(() =>
    expect(one.getAttribute('data-state')).toBe('delayed-open'),
  )
  // One provider knows a tooltip is already showing, so the next opens at once.
  await hover(two)
  expect(two.getAttribute('data-state')).toBe('instant-open')
})

test('Tooltip outside AppTooltipProvider still brings its own provider', async () => {
  await render(pair)
  const [one, two] = Array.from(document.querySelectorAll('button'))
  await hover(one)
  await vi.waitFor(() =>
    expect(one.getAttribute('data-state')).toBe('delayed-open'),
  )
  await hover(two)
  expect(two.getAttribute('data-state')).toBe('closed')
  await vi.waitFor(() =>
    expect(two.getAttribute('data-state')).toBe('delayed-open'),
  )
})

test('Tooltip inside a portal scope leaves the box its trigger is in', async () => {
  // A row with `content-visibility` clips an in-place label and re-bases its
  // fixed position; the scope sends the label to the portal container.
  await render(
    <>
      <div data-box="plain">
        <Tooltip content="In place" asChild>
          <button type="button">Plain</button>
        </Tooltip>
      </div>
      <TooltipPortalScope>
        <div data-box="contained">
          <Tooltip content="Portalled" asChild>
            <button type="button">Contained</button>
          </Tooltip>
        </div>
      </TooltipPortalScope>
    </>,
  )
  const button = (text: string) =>
    Array.from(document.querySelectorAll('button')).find(
      (element) => element.textContent === text,
    )!
  // Radix repeats the label for assistive technology inside the card.
  const card = (text: string) =>
    Array.from(document.querySelectorAll('.z-50')).find((element) =>
      element.textContent?.startsWith(text),
    )
  await act(async () => button('Plain').focus())
  await vi.waitFor(() => expect(card('In place')).toBeDefined())
  expect(card('In place')?.closest('[data-box]')).not.toBeNull()
  await act(async () => button('Contained').focus())
  await vi.waitFor(() => expect(card('Portalled')).toBeDefined())
  expect(card('Portalled')?.closest('[data-box]')).toBeNull()
})
