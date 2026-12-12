import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import SearchDocFilterRail from '../search-doc-filter-rail'

const docs = Array.from({ length: 8 }, (_, index) => ({
  doc_id: String(index),
  doc_name: `Source ${index}.pdf`,
  count: 1,
}))
const change = vi.fn()

function Surface({ disabled = false }: { disabled?: boolean }) {
  const [selected, setSelected] = useState<string[] | null>(null)
  return (
    <SearchDocFilterRail
      docAggs={docs}
      selectedDocIds={selected}
      disabled={disabled}
      onSelectionChange={(ids) => {
        setSelected(ids)
        change(ids)
      }}
    />
  )
}

let root: Root
let host: HTMLDivElement
let disclosure: HTMLButtonElement
let panel: HTMLElement

const click = async (element: HTMLElement) => act(async () => element.click())
const reset = () =>
  Array.from(host.querySelectorAll('button')).find(
    (button) => button.textContent === 'Reset',
  )!

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  change.mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<Surface />))
  disclosure = host.querySelector('button[aria-controls]')!
  panel = document.getElementById(disclosure.getAttribute('aria-controls')!)!
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('starts collapsed in a narrow column and leaves the same controls available in a wide one', async () => {
  expect(disclosure.getAttribute('aria-expanded')).toBe('false')
  expect(disclosure.textContent).toContain('8/8')
  expect(panel.classList.contains('hidden')).toBe(true)
  // jsdom has no container layout. The wide override must still expose the
  // controls when the narrow disclosure is collapsed.
  expect(disclosure.classList.contains('@3xl:hidden')).toBe(true)
  expect(panel.classList.contains('@3xl:block')).toBe(true)
  expect(panel.hidden).toBe(false)
  expect(panel.getAttribute('aria-hidden')).toBeNull()
  expect(panel.querySelectorAll('[role="checkbox"]')).toHaveLength(8)

  await click(disclosure)
  expect(disclosure.getAttribute('aria-expanded')).toBe('true')
  expect(panel.classList.contains('hidden')).toBe(false)
  await click(disclosure)
  expect(disclosure.getAttribute('aria-expanded')).toBe('false')
  expect(panel.classList.contains('hidden')).toBe(true)
  expect(panel.classList.contains('@3xl:block')).toBe(true)
  expect(change).not.toHaveBeenCalled()
})

it('retains the local name filter and selection on close and can reset without reopening', async () => {
  await click(disclosure)
  const search = panel.querySelector<HTMLInputElement>('input[type="search"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search, 'source 6')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const only = panel.querySelector<HTMLButtonElement>(
    'button[aria-label="Show only Source 6.pdf"]',
  )!
  only.focus()
  await click(only)
  const checkbox = panel.querySelector<HTMLButtonElement>('[role="checkbox"]')!
  expect(document.activeElement).toBe(checkbox)
  await click(disclosure)
  expect(change).toHaveBeenCalledExactlyOnceWith(['6'])
  expect(disclosure.textContent).toContain('1/8')

  await click(disclosure)
  expect(panel.querySelector('input[type="search"]')).toBe(search)
  expect(search.value).toBe('source 6')
  expect(checkbox.getAttribute('aria-checked')).toBe('true')
  await click(checkbox)
  await click(disclosure)
  expect(change).toHaveBeenLastCalledWith([])
  expect(disclosure.textContent).toContain('0/8')
  await act(async () => root.render(<Surface disabled />))
  expect(reset().disabled).toBe(true)
  await act(async () => root.render(<Surface />))
  reset().focus()
  await click(reset())
  expect(document.activeElement).toBe(disclosure)
  expect(change.mock.calls).toEqual([[['6']], [[]], [null]])
  expect(disclosure.textContent).toContain('8/8')
  expect(disclosure.getAttribute('aria-expanded')).toBe('false')
})
