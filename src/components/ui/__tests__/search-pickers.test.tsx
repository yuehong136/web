import { act, createRef, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { MultiSelectWithSearch } from '../multi-select-with-search'
import { SelectWithSearch } from '../select-with-search'
import { SliderWithInput } from '../slider-with-input'
import { findOption, installFloatingDom } from './helpers/floating-dom'
import { createReactHarness } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
let restore: () => void
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  restore = installFloatingDom()
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  restore()
  vi.unstubAllGlobals()
})

const inputText = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const pressEnter = async (input: HTMLInputElement, isComposing = false) => {
  const key = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key: 'Enter',
    isComposing,
  })
  await act(async () => {
    input.dispatchEvent(key)
  })
  return key
}
const search = () =>
  document.querySelector<HTMLInputElement>('input[role="combobox"]')!
const options = [
  { value: 'empty', label: 'Loading', options: [] },
  {
    label: 'Sources',
    options: [
      { value: 'unavailable', label: 'Archived', disabled: true },
      { value: 'x', label: 'Document', keywords: ['annual report'] },
      { value: 'y', label: 'Website' },
    ],
  },
]

it.each(['ArrowDown', 'ArrowUp'])(
  'opens the single and multiple search dialogs with %s and keeps modified and IME keys intact',
  async (key) => {
    const change = vi.fn()
    await render(
      <>
        <SelectWithSearch
          ariaLabel="Period"
          options={options}
          onChange={change}
        />
        <MultiSelectWithSearch
          aria-label="Periods"
          options={options}
          onChange={change}
        />
      </>,
    )
    const triggers = document.querySelectorAll<HTMLButtonElement>(
      'button[role="combobox"]',
    )
    expect(triggers).toHaveLength(2)
    for (const trigger of triggers) {
      await act(async () => trigger.focus())
      const arrow = async (init: KeyboardEventInit) => {
        const event = new KeyboardEvent('keydown', {
          key,
          bubbles: true,
          cancelable: true,
          ...init,
        })
        await act(async () => trigger.dispatchEvent(event))
        return event.defaultPrevented
      }
      expect(await arrow({ isComposing: true })).toBe(false)
      expect(await arrow({ ctrlKey: true })).toBe(false)
      expect(search()).toBeNull()
      expect(await arrow({})).toBe(true)
      await vi.waitFor(() => expect(document.activeElement).toBe(search()))
      expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
      expect(trigger.getAttribute('aria-expanded')).toBe('true')
      expect(
        document.getElementById(trigger.getAttribute('aria-controls')!),
      ).toBe(document.querySelector('[role="dialog"]'))
      await act(async () => trigger.click())
      await vi.waitFor(() => expect(search()).toBeNull())
      expect(change).not.toHaveBeenCalled()
    }
  },
)

it('associates the external field, tracks late options and remains closed after re-enabling', async () => {
  const ref = createRef<HTMLButtonElement>()
  const update = vi.fn()
  const field = (disabled: boolean, ready = true) => (
    <SelectWithSearch
      ref={ref}
      id="kind"
      value="x"
      aria-label="Resource type"
      aria-invalid
      aria-describedby="error"
      options={ready ? options : []}
      fallbackLabel="Saved"
      disabled={disabled}
      onChange={update}
    />
  )
  await render(field(false, false))
  const trigger = document.getElementById('kind')!
  expect(ref.current).toBe(trigger)
  expect(trigger.getAttribute('aria-describedby')).toBe('error')
  expect(trigger.getAttribute('aria-invalid')).toBe('true')
  expect(trigger.textContent).toContain('Saved')
  await render(field(false))
  expect(trigger.textContent).toContain('Document')
  await act(async () => trigger.click())
  expect(search()).toBeTruthy()
  expect(findOption('Loading')).toBeUndefined()
  expect(
    document.querySelector('[role="dialog"]')?.getAttribute('aria-label'),
  ).toBe('Resource type')
  await render(field(true))
  expect(ref.current?.disabled).toBe(true)
  await render(field(false))
  expect(trigger.getAttribute('aria-expanded')).not.toBe('true')
  expect(search()).toBeNull()
  expect(update).not.toHaveBeenCalled()
})

it('filters by group and keywords, ignores IME and disabled rows, and never submits a parent form', async () => {
  const change = vi.fn()
  const submit = vi.fn()
  await render(
    <form onSubmit={submit}>
      <SelectWithSearch options={options} onChange={change} />
    </form>,
  )
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('button[role="combobox"]')!
      .click(),
  )
  await act(async () => findOption('Archived')!.click())
  expect(change).not.toHaveBeenCalled()
  await inputText(search(), 'absent')
  expect((await pressEnter(search())).defaultPrevented).toBe(true)
  await inputText(search(), 'ＳＯＵＲＣＥＳ annual')
  expect(findOption('Website')).toBeUndefined()
  expect(findOption('Document')).toBeTruthy()
  await pressEnter(search(), true)
  expect(change).not.toHaveBeenCalled()
  await pressEnter(search())
  expect(change.mock.calls).toEqual([['x']])
  expect(submit).not.toHaveBeenCalled()
})

it('keeps off-page values and the open search, with independent chip actions and focus recovery', async () => {
  function Field() {
    const [value, setValue] = useState(['offpage', 'x'])
    return (
      <MultiSelectWithSearch
        aria-label="Libraries"
        value={value}
        options={options}
        onChange={setValue}
        allowClear
      />
    )
  }
  await render(<Field />)
  const trigger = document.querySelector<HTMLButtonElement>(
    'button[role="combobox"]',
  )!
  expect(document.querySelector('button button')).toBeNull()
  await act(async () => trigger.click())
  await inputText(search(), 'web')
  await act(async () => findOption('Website')!.click())
  expect(search().value).toBe('web')
  expect(findOption('Website')?.getAttribute('aria-selected')).toBe('true')
  expect(trigger.textContent).toContain('offpage, Document, Website')
  await act(async () => trigger.click())
  const remove = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Remove Document"]',
  )!
  await act(async () => remove.click())
  expect(trigger.textContent).toContain('offpage, Website')
  expect(document.activeElement).toBe(trigger)
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
      .click(),
  )
  expect(trigger.textContent).not.toContain('offpage')
  expect(document.activeElement).toBe(trigger)
})

it('gives every slider control a label and keeps incomplete numbers out of the live value', async () => {
  const change = vi.fn()
  function Parameter() {
    const [value, setValue] = useState(0.25)
    return (
      <SliderWithInput
        label="Similarity"
        value={value}
        onChange={(next) => {
          change(next)
          setValue(next)
        }}
      />
    )
  }
  await render(<Parameter />)
  const input = document.querySelector<HTMLInputElement>(
    'input[type="number"]',
  )!
  for (const selector of [
    '[role="switch"]',
    'input[type="number"]',
    'input[type="range"]',
  ]) {
    expect(
      document.querySelector(selector)?.getAttribute('aria-label'),
      selector,
    ).toBe('Similarity')
  }
  await act(async () => input.focus())
  await inputText(input, '')
  expect(change).not.toHaveBeenCalled()
  await act(async () => input.blur())
  expect(input.valueAsNumber).toBe(0.25)
  await act(async () => input.focus())
  await inputText(input, '2')
  expect(change).not.toHaveBeenCalled()
  expect((await pressEnter(input)).defaultPrevented).toBe(true)
  expect(change.mock.calls).toEqual([[1]])
  expect(input.valueAsNumber).toBe(1)
})

it('lets an option match a normalized structured query without changing ordinary keyword search', async () => {
  const choose = vi.fn()
  const option = (n: number) => ({
    value: 'file-05-' + n,
    label: 'Line ' + n,
    keywords: ['narration'],
    matchQuery: (q: string) =>
      q.startsWith('shot ') ? Number(q.slice(5)) === n : undefined,
  })
  await render(
    <SelectWithSearch options={[option(4), option(5)]} onChange={choose} />,
  )
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('button[role="combobox"]')!
      .click(),
  )
  await inputText(search(), '  Ｓｈｏｔ ０５ ')
  expect(findOption('Line 4')).toBeUndefined()
  expect(findOption('Line 5')).toBeTruthy()
  await inputText(search(), 'narration')
  expect(findOption('Line 4')).toBeTruthy()
  expect(findOption('Line 5')).toBeTruthy()
  expect(choose).not.toHaveBeenCalled()
})

it('continues multi-selection after pointer, filter and keyboard toggles without submitting', async () => {
  const submitted = vi.fn()
  function Field() {
    const [value, setValue] = useState<string[]>([])
    return (
      <form onSubmit={submitted}>
        <MultiSelectWithSearch
          aria-label="Sources"
          options={options}
          value={value}
          onChange={setValue}
        />
        <output>{value.join(',')}</output>
      </form>
    )
  }
  await render(<Field />)
  const trigger = document.querySelector<HTMLButtonElement>(
    'button[role="combobox"]',
  )!
  const value = () => document.querySelector('output')!.textContent
  await act(async () => trigger.click())
  const input = search()
  await vi.waitFor(() => expect(document.activeElement).toBe(input))
  await act(async () => findOption('Archived')!.click())
  expect(value()).toBe('')
  await act(async () => findOption('Document')!.click())
  await act(async () => findOption('Website')!.click())
  expect(value()).toBe('x,y')
  expect(document.activeElement).toBe(input)
  await inputText(input, 'web')
  await pressEnter(input, true)
  expect(value()).toBe('x,y')
  await pressEnter(input)
  expect(value()).toBe('x')
  expect(search()).toBe(input)
  expect(input.value).toBe('web')
  expect(submitted).not.toHaveBeenCalled()
  await act(async () =>
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ),
  )
  await vi.waitFor(() => expect(search()).toBeNull())
})
