import { act, createRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../accordion'
import { Button } from '../button'
import { Label } from '../label'
import { Checkbox } from '../checkbox'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../collapsible'
import { RadioGroup, RadioGroupItem } from '../radio-group'
import { Slider } from '../slider'
import { Switch } from '../switch'
import { byRole, createReactHarness, press } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

test('buttons and mixed checkboxes use an outline that survives forced colors', async () => {
  await render(
    <>
      <Button>Save</Button>
      <Checkbox aria-label="Select all" checked="indeterminate" />
    </>,
  )
  const controls = document.querySelectorAll('button')
  expect(controls).toHaveLength(2)
  for (const control of controls) {
    expect(control.classList.contains('focus-ring')).toBe(true)
  }
})

test('checkbox and switch keep their labelled native buttons and report one value per action', async () => {
  const check = vi.fn()
  const toggle = vi.fn()
  const submit = vi.fn()
  await render(
    <form
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Label htmlFor="all">All results</Label>
      <Checkbox id="all" checked="indeterminate" onCheckedChange={check} />
      <Label htmlFor="stream">Stream</Label>
      <Switch id="stream" name="stream" value="yes" onCheckedChange={toggle} />
      <Switch disabled aria-label="Unavailable" onCheckedChange={toggle} />
      <button type="submit">Save</button>
    </form>,
  )
  const [all] = byRole('checkbox')
  const [stream, disabled] = byRole('switch')
  expect(all.getAttribute('aria-checked')).toBe('mixed')
  await press('Enter', all)
  expect(submit).not.toHaveBeenCalled()
  expect(all.id).toBe('all')
  expect(stream.id).toBe('stream')
  for (const label of document.querySelectorAll('label'))
    await act(async () => label.click())
  await act(async () => disabled.click())
  expect(check.mock.calls).toEqual([[true]])
  expect(toggle.mock.calls).toEqual([[true]])
  expect(stream.getAttribute('aria-checked')).toBe('true')
  expect(new FormData(document.querySelector('form')!).get('stream')).toBe(
    'yes',
  )
  expect(submit).not.toHaveBeenCalled()
})

test('radio labels change the submitted value and a disabled group is inert', async () => {
  const change = vi.fn()
  const field = (disabled: boolean) => (
    <form>
      <RadioGroup
        name="mode"
        defaultValue="a"
        disabled={disabled}
        onValueChange={change}
      >
        <Label>
          <RadioGroupItem value="a" />A
        </Label>
        <Label>
          <RadioGroupItem value="b" />B
        </Label>
      </RadioGroup>
    </form>
  )
  await render(field(false))
  await act(async () => document.querySelectorAll('label')[1].click())
  expect(new FormData(document.querySelector('form')!).get('mode')).toBe('b')
  await render(field(true))
  await act(async () => byRole('radio')[0].click())
  expect(change.mock.calls).toEqual([['b']])
})

test('keyboard slider changes commit in the same units as the value', async () => {
  const changed = vi.fn()
  const committed = vi.fn()
  await render(
    <Slider
      defaultValue={[0.4]}
      min={0}
      max={1}
      step={0.01}
      aria-label="Threshold"
      onValueChange={changed}
      onValueCommit={committed}
    />,
  )
  const input = document.querySelector<HTMLInputElement>('input[type="range"]')!
  expect(input.getAttribute('aria-label')).toBe('Threshold')
  await press('ArrowRight', input)
  expect(changed.mock.calls).toEqual([[[0.41]]])
  expect(committed.mock.calls).toEqual([[[0.41]]])
  await press('PageUp', input)
  expect(committed).toHaveBeenLastCalledWith([0.51])
  await press('PageDown', input)
  expect(committed).toHaveBeenLastCalledWith([0.41])
  const enter = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  })
  input.dispatchEvent(enter)
  expect(enter.defaultPrevented).toBe(true)
})

test('composing a link keeps both refs, the accessible name and click handlers', async () => {
  const outer = createRef<HTMLButtonElement>()
  const child = createRef<HTMLAnchorElement>()
  const calls: string[] = []
  await render(
    <Button asChild ref={outer} onClick={() => calls.push('parent')}>
      <a
        href="#sources"
        ref={child}
        onClick={(event) => {
          event.preventDefault()
          calls.push('link')
        }}
      >
        Sources
      </a>
    </Button>,
  )
  const link = document.querySelector('a')!
  expect(document.querySelector('button')).toBeNull()
  expect(outer.current).toBe(link)
  expect(child.current).toBe(link)
  expect(link.textContent).toBe('Sources')
  await act(async () => link.click())
  expect(calls).toEqual(['link', 'parent'])
})

test('collapsible renders one button and multi-accordion preserves the other panel', async () => {
  await render(
    <>
      <Collapsible>
        <CollapsibleTrigger render={<Button />}>Details</CollapsibleTrigger>
        <CollapsibleContent>Evidence</CollapsibleContent>
      </Collapsible>
      <Accordion type="multiple" defaultValue={['a']}>
        {['a', 'b'].map((value) => (
          <AccordionItem value={value} key={value}>
            <AccordionTrigger>{value}</AccordionTrigger>
            <AccordionContent>{value}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </>,
  )
  const buttons = Array.from(document.querySelectorAll('button'))
  expect(buttons).toHaveLength(3)
  await act(async () => buttons[0].click())
  await act(async () => buttons[2].click())
  expect(buttons.map((b) => b.getAttribute('aria-expanded'))).toEqual([
    'true',
    'true',
    'true',
  ])
  expect(document.body.textContent).toContain('Evidence')
})
