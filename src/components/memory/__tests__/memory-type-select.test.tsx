import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { it, expect, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { MemoryTypeSelect } from '../MemoryTypeSelect'
import {
  getMemorySettingsValues,
  selectedMemoryTypes,
} from '../memory-settings-form'
import type { Memory } from '@/types/memory'

it('repairs missing or repeated raw selections on load and preserves optional type order', () => {
  expect(getMemorySettingsValues().memory_type).toEqual(['raw'])
  const memory = {
    memory_type: ['semantic', 'semantic', 'raw', 'raw', 'episodic'],
  } as Memory
  expect(getMemorySettingsValues(memory).memory_type).toEqual([
    'raw',
    'semantic',
    'episodic',
  ])
  expect(selectedMemoryTypes(['procedural'])).toEqual(['raw', 'procedural'])
  expect(selectedMemoryTypes([])).toEqual(['raw'])
})

it('never exposes a remove action for raw, including a legacy selection and a cleared form', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  const node = document.createElement('div')
  document.body.append(node)
  const root = createRoot(node)
  const changed = vi.fn()
  function Form() {
    const [value, set] = useState(['semantic', 'semantic'])
    return (
      <MemoryTypeSelect
        value={value}
        onChange={(next) => {
          changed(next)
          set(next)
        }}
      />
    )
  }
  try {
    await setProductLanguage('en-US')
    await act(async () => root.render(<Form />))
    expect(node.textContent).toContain('Raw')
    expect(node.querySelector('[aria-label="Remove Raw"]')).toBeNull()
    const buttons = node.querySelectorAll<HTMLButtonElement>(
      '[aria-label="Remove Semantic"]',
    )
    expect(buttons).toHaveLength(1)
    await act(async () => buttons[0].click())
    expect(changed).toHaveBeenCalledExactlyOnceWith(['raw'])
    expect(node.textContent).toContain('Raw')
    expect(node.querySelector('[aria-label="Remove Raw"]')).toBeNull()
  } finally {
    act(() => root.unmount())
    node.remove()
    vi.unstubAllGlobals()
  }
})
