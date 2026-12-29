import { act, useState } from 'react'
import type { FilterValue } from '../types'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { useFilterCollections } from '../hooks/use-document-filters'
import { FilterPopover } from '../document-filter-popover'

it('a field-name search keeps nested values and sends metadata grouped by field', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await changeLanguage('en-US')
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const onChange = vi.fn()
  const field = 'International project'
  const click = (button: HTMLElement) => act(async () => button.click())
  try {
    function Panel() {
      const [value, setValue] = useState<FilterValue>({ metadata: {} })
      return (
        <FilterPopover
          label="Metadata"
          value={value}
          onChange={(next) => {
            setValue(next)
            onChange(next)
          }}
          filters={[
            {
              field: 'metadata',
              label: 'Metadata',
              canSearch: true,
              list: [
                {
                  id: field,
                  label: field,
                  count: 8,
                  list: [{ id: 'Ada', label: 'Ada', count: 8 }],
                },
              ],
            },
          ]}
        >
          <button type="button">Metadata</button>
        </FilterPopover>
      )
    }
    await act(async () => root.render(<Panel />))
    await click(container.querySelector('button')!)
    expect(
      document.querySelector('[role=dialog]')?.getAttribute('aria-label'),
    ).toBe('Metadata')
    const search =
      document.querySelector<HTMLInputElement>('input[type=search]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(search, 'international')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const toggle = document.querySelector<HTMLButtonElement>(
      '[role=dialog] button[aria-expanded=false]',
    )!
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const label = document.querySelector('label')!
    expect(label.textContent).toBe('Ada')
    await click(label)
    expect(
      document.querySelector('[role=checkbox]')?.getAttribute('aria-checked'),
    ).toBe('true')
    await click(
      Array.from(document.querySelectorAll('button')).find(
        (button) => button.textContent === 'Confirm',
      )!,
    )
    expect(onChange).toHaveBeenCalledWith({ metadata: { [field]: ['Ada'] } })
    await click(container.querySelector('button')!)
    const fieldButton = document.querySelector<HTMLButtonElement>(
      '[role=dialog] button[aria-expanded]',
    )!
    if (fieldButton.getAttribute('aria-expanded') === 'false')
      await click(fieldButton)
    await click(document.querySelector('label')!)
    await click(
      Array.from(document.querySelectorAll('button')).find(
        (button) => button.textContent === 'Confirm',
      )!,
    )
    expect(onChange).toHaveBeenLastCalledWith({ metadata: {} })
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})

it('keeps restrictions not present in a keyword result available for removal', async () => {
  const selection = {
    type: ['pdf'],
    run: ['4'],
    metadata: { Region: ['East'], Year: ['2026'] },
  }
  const result = {
    suffix: { txt: 1 },
    run_status: { '3': 1 },
    metadata: { Region: { West: 1 } },
  }
  function Facets() {
    const collections = useFilterCollections(result, selection.run, selection)
    return (
      <>
        {collections.map(({ field, list }) => (
          <div key={field}>
            {list.map((item) => (
              <span key={item.id}>
                {item.label} {item.count} {item.list?.map((child) => child.id)}
              </span>
            ))}
          </div>
        ))}
      </>
    )
  }
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(<Facets />))
    expect(container.textContent).toContain('TXT 1')
    expect(container.textContent).toContain('PDF')
    expect(container.textContent).toContain('East')
    expect(container.textContent).toContain('West')
    expect(container.textContent).toContain('2026')
  } finally {
    await act(async () => root.unmount())
  }
})
