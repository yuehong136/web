import { act, useState } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs'
import { SegmentedControl } from '../segmented-control'
import { byRole, createReactHarness, press } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterEach(cleanup)

// Only the active panel is available to the user, including with forceMount.
const visiblePanel = () =>
  document.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')

function SectionTabs({ onChange }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState('general')
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        onChange?.(next)
        setValue(next)
      }}
    >
      <TabsList aria-label="Sections">
        <TabsTrigger value="general">General</TabsTrigger>
        <TabsTrigger value="members" disabled>
          Members
        </TabsTrigger>
        <TabsTrigger value="billing">Billing</TabsTrigger>
      </TabsList>
      <TabsContent value="general">General panel</TabsContent>
      <TabsContent value="billing">Billing panel</TabsContent>
    </Tabs>
  )
}

test('Tabs expose tablist semantics and move with arrow keys', async () => {
  const onChange = vi.fn()
  await render(<SectionTabs onChange={onChange} />)

  const [general, members, billing] = byRole('tab')
  expect(byRole('tablist')[0]?.getAttribute('aria-label')).toBe('Sections')
  expect(general.getAttribute('aria-selected')).toBe('true')
  const panel = visiblePanel()
  expect(panel?.textContent).toBe('General panel')
  expect(panel?.getAttribute('aria-labelledby')).toBe(general.id)

  await act(async () => general.focus())
  // Roving focus: only the focused tab stays in the Tab order.
  expect(general.tabIndex).toBe(0)
  expect(billing.tabIndex).toBe(-1)
  // ArrowRight skips the disabled tab and activates the next one on focus.
  await press('ArrowRight', general)
  expect(document.activeElement).toBe(billing)
  expect(members.getAttribute('aria-selected')).toBe('false')
  expect(onChange).toHaveBeenLastCalledWith('billing')
  expect(billing.getAttribute('aria-selected')).toBe('true')
  expect(visiblePanel()?.textContent).toBe('Billing panel')

  await press('Home', billing)
  expect(document.activeElement).toBe(general)
  expect(onChange).toHaveBeenLastCalledWith('general')
})

test('the segmented Tabs variant keeps tab semantics', async () => {
  await render(
    <Tabs defaultValue="a">
      <TabsList variant="segmented" aria-label="Mode">
        <TabsTrigger value="a">A</TabsTrigger>
        <TabsTrigger value="b">B</TabsTrigger>
      </TabsList>
      <TabsContent value="a">Panel A</TabsContent>
      <TabsContent value="b">Panel B</TabsContent>
    </Tabs>,
  )
  expect(byRole('tablist')[0]?.dataset.variant).toBe('segmented')
  const [, second] = byRole('tab')
  await act(async () => byRole('tab')[0].focus())
  await press('ArrowRight')
  expect(document.activeElement).toBe(second)
  expect(visiblePanel()?.textContent).toBe('Panel B')
})

function ViewSwitch({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState<'grid' | 'list'>('grid')
  return (
    <SegmentedControl
      aria-label="View"
      iconOnly
      value={value}
      onValueChange={(next) => {
        onChange(next)
        setValue(next)
      }}
      options={[
        { value: 'grid', label: 'Grid', icon: <svg /> },
        { value: 'list', label: 'List', icon: <svg /> },
      ]}
    />
  )
}

test('SegmentedControl is a named radio group that keeps one choice', async () => {
  const onChange = vi.fn()
  await render(<ViewSwitch onChange={onChange} />)

  const group = byRole('radiogroup')[0]
  expect(group.getAttribute('aria-label')).toBe('View')
  const [grid, list] = byRole('radio')
  // Icon-only items stay named, and the choice is not shown by colour alone.
  expect(grid.getAttribute('aria-label')).toBe('Grid')
  expect(grid.getAttribute('aria-checked')).toBe('true')
  expect(list.getAttribute('aria-checked')).toBe('false')

  // Pressing the chosen item again must not clear the selection.
  await act(async () => grid.click())
  expect(onChange).not.toHaveBeenCalled()
  expect(grid.getAttribute('aria-checked')).toBe('true')

  // Radio semantics: arrow keys move the focus and the choice together.
  await act(async () => grid.focus())
  await press('ArrowRight', grid)
  expect(document.activeElement).toBe(list)
  expect(onChange).toHaveBeenCalledWith('list')
  expect(list.getAttribute('aria-checked')).toBe('true')
  expect(grid.getAttribute('aria-checked')).toBe('false')
  await press('Home')
  expect(document.activeElement).toBe(grid)
  await press('End')
  expect(document.activeElement).toBe(list)
  await press('ArrowUp')
  await press('ArrowDown')
  expect(document.activeElement).toBe(list)
  expect(onChange.mock.calls).toEqual([['list'], ['grid'], ['list']])
})

test('a text SegmentedControl takes form-field attributes and fills its row', async () => {
  const onChange = vi.fn()
  await render(
    <SegmentedControl
      id="mode-field"
      aria-labelledby="mode-label"
      aria-describedby="mode-help"
      fullWidth
      itemClassName="px-space-xs"
      value="token"
      onValueChange={onChange}
      options={[
        { value: 'token', label: 'Token size' },
        { value: 'delimiter', label: 'Delimiters', disabled: true },
      ]}
    />,
  )
  const group = byRole('radiogroup')[0]
  // FormControl passes the field's id and description to the group.
  expect(group.id).toBe('mode-field')
  expect(group.getAttribute('aria-labelledby')).toBe('mode-label')
  expect(group.getAttribute('aria-describedby')).toBe('mode-help')
  expect(group.className).toContain('w-full')
  const [token, delimiter] = byRole('radio')
  expect(token.textContent).toBe('Token size')
  expect(token.hasAttribute('aria-label')).toBe(false)
  expect(token.className).toContain('flex-1')
  expect(group.classList.contains('px-space-xs')).toBe(false)
  expect(token.classList.contains('px-space-xs')).toBe(true)
  expect(delimiter.classList.contains('px-space-xs')).toBe(true)
  expect((delimiter as HTMLButtonElement).disabled).toBe(true)
  await act(async () => delimiter.click())
  expect(onChange).not.toHaveBeenCalled()
})

test('forceMount keeps a draft in an inactive panel without showing it', async () => {
  await render(
    <Tabs defaultValue="one">
      <TabsList>
        <TabsTrigger value="one">One</TabsTrigger>
        <TabsTrigger value="two">Two</TabsTrigger>
      </TabsList>
      <TabsContent value="one" forceMount>
        <input aria-label="Draft" />
      </TabsContent>
      <TabsContent value="two">Second</TabsContent>
    </Tabs>,
  )
  const draft = document.querySelector('input')!
  draft.value = 'keep'
  await act(async () => byRole('tab')[1].click())
  expect(
    document.querySelectorAll('[role="tabpanel"][data-state="active"]'),
  ).toHaveLength(1)
  await vi.waitFor(() =>
    expect(draft.closest('[role="tabpanel"]')?.hasAttribute('hidden')).toBe(
      true,
    ),
  )
  expect(draft.isConnected).toBe(true)
  expect(visiblePanel()?.textContent).toBe('Second')
  await act(async () => byRole('tab')[0].click())
  expect(visiblePanel()?.querySelector('input')?.value).toBe('keep')
})

describe('the sliding surface', () => {
  const box = { left: 0, top: 2, width: 40, height: 24 }
  const sides = {
    offsetLeft: 'left',
    offsetTop: 'top',
    offsetWidth: 'width',
    offsetHeight: 'height',
  } as const
  let laidOut = false

  beforeEach(() => {
    laidOut = false
    for (const [property, side] of Object.entries(sides))
      vi.spyOn(
        HTMLElement.prototype,
        property as keyof typeof sides,
        'get',
      ).mockImplementation(function (this: HTMLElement) {
        if (!laidOut) return 0
        const index = byRole('radio').indexOf(this)
        return side === 'left' ? index * 40 : box[side]
      })
  })
  afterEach(() => vi.restoreAllMocks())

  const surface = () =>
    document.querySelector<HTMLElement>('[data-slot="sliding-indicator"]')!
  const views = (value: string) => (
    <SegmentedControl
      aria-label="View"
      value={value}
      onValueChange={() => undefined}
      options={[
        { value: 'list', label: 'List' },
        { value: 'grid', label: 'Grid' },
        { value: 'board', label: 'Board' },
      ]}
    />
  )

  test('stays out of sight until the options have a size', async () => {
    await render(views('grid'))
    expect(surface().hidden).toBe(true)
    // Nothing was placed, so the first real position is not a move.
    expect(surface().style.getPropertyValue('--active-tab-left')).toBe('')

    laidOut = true
    await render(views('grid'))
    expect(surface().hidden).toBe(false)
    expect(surface().style.getPropertyValue('--active-tab-left')).toBe('40px')
    expect(surface().style.getPropertyValue('--active-tab-width')).toBe('40px')
  })

  test('follows the choice and is no option of its own', async () => {
    laidOut = true
    await render(views('list'))
    const before = surface()
    await render(views('board'))
    // The same element moves: a new one could not slide.
    expect(surface()).toBe(before)
    expect(before.style.getPropertyValue('--active-tab-left')).toBe('80px')
    expect(before.getAttribute('aria-hidden')).toBe('true')
    expect(byRole('radio')).toHaveLength(3)
  })

  test('sits in a tab list next to the tabs', async () => {
    await render(<SectionTabs />)
    expect(surface().parentElement?.getAttribute('role')).toBe('tablist')
    expect(surface().getAttribute('aria-hidden')).toBe('true')
    expect(byRole('tab')).toHaveLength(3)
  })
})
