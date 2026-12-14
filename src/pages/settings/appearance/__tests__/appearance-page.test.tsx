import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import { ensureLocaleLoaded, setProductLanguage } from '@/locales/i18n'
import {
  APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE,
  getAppearance,
  setAppearance,
  type AppearancePreset,
} from '@/themes'
import { AppearancePage } from '../appearance-page'

const { render, cleanup } = createReactHarness()

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  setAppearance(DEFAULT_APPEARANCE)
  await setProductLanguage('en-US')
  await ensureLocaleLoaded('en-US', ['appearance'])
  await render(<AppearancePage />)
})

afterEach(async () => {
  await cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

async function choosePreset(preset: AppearancePreset) {
  const choice = document.querySelector<HTMLInputElement>(
    `input[type=radio][value="${preset}"]`,
  )!
  await act(async () => choice.click())
  expect(choice.checked).toBe(true)
  expect(getAppearance().preset).toBe(preset)
}

it('changes reading independently of color and can disable table decoration', async () => {
  await choosePreset('clay')
  expect(getAppearance().reading).toBe('modern')
  const book = document.querySelector<HTMLInputElement>('input[value="book"]')!
  await act(async () => book.click())
  await choosePreset('ink')
  expect(getAppearance().reading).toBe('book')
  expect(book.checked).toBe(true)
  const plain = Array.from(
    document.querySelectorAll<HTMLElement>('[role=radio]'),
  ).find((el) => el.textContent === 'Plain')!
  await act(async () => plain.click())
  expect(getAppearance().tableView).toBe('plain')
  expect(document.documentElement.dataset.tableView).toBe('plain')
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Restore defaults"]',
      )!
      .click(),
  )
  expect(getAppearance().tableView).toBe('auto')
  expect(getAppearance().reading).toBe('modern')
})

it('keeps the sample source and follow-up open while comparing palettes', async () => {
  const swatches = document.querySelectorAll<HTMLElement>(
    'fieldset [data-preset]',
  )
  const displayed = Array.from(swatches, (swatch) => swatch.dataset.preset)
  expect(displayed.slice(0, 3)).toEqual(['ink', 'pine', 'paperBlue'])
  expect([...displayed].sort()).toEqual([...APPEARANCE_PRESETS].sort())
  expect(
    Array.from(swatches).every((swatch) => swatch.tagName === 'SPAN'),
  ).toBe(true)
  await choosePreset('pine')
  const selected = document.querySelector('fieldset input:checked')!
  expect(
    document.getElementById(selected.getAttribute('aria-labelledby')!)
      ?.textContent,
  ).toBe('Pine Ink')
  expect(
    document.getElementById(selected.getAttribute('aria-describedby')!)
      ?.textContent,
  ).toContain('citations')
  const preview = document.querySelector('section[aria-label="Live preview"]')!
  const [source, followUp] = preview.querySelectorAll<HTMLButtonElement>(
    'button[aria-controls]',
  )
  const panel = (control: Element) =>
    document.getElementById(control.getAttribute('aria-controls')!)!
  expect(panel(source).hidden).toBe(true)
  expect(panel(followUp).hidden).toBe(true)
  await act(async () => source.click())
  expect(panel(source).hidden).toBe(false)
  expect(panel(followUp).hidden).toBe(true)
  await act(async () => followUp.click())
  await choosePreset('paperBlue')
  expect(preview.textContent).toContain('Paper Blue')
  for (const control of [source, followUp]) {
    expect(control.getAttribute('aria-expanded')).toBe('true')
    expect(panel(control).hidden).toBe(false)
  }
  await act(async () => source.click())
  expect(panel(source).hidden).toBe(true)
  expect(panel(followUp).hidden).toBe(false)
})

it('keeps focus on the custom palette slider across repeated keyboard commits', async () => {
  await choosePreset('custom')
  const initial = getAppearance().custom.accentChroma
  const slider = document.querySelector<HTMLElement>(
    'input[type=range], [role=slider]',
  )!
  await act(async () => slider.focus())
  await press('ArrowRight')
  expect(document.activeElement).toBe(slider)
  await press('ArrowRight')
  expect(getAppearance().custom.accentChroma).toBeCloseTo(initial + 0.01, 3)
  await choosePreset('pine')
  await choosePreset('custom')
  expect(getAppearance().custom.accentChroma).toBeCloseTo(initial + 0.01, 3)
})
