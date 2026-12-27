import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import type { InstanceModelInput } from '@/api/llm-provider-types'
import { DiscoverySelection } from '../discovery-selection'

it('exposes every selected deployment and keeps keyboard focus on removal', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await changeLanguage('en-US')
  const node = document.createElement('div')
  document.body.append(node)
  const root = createRoot(node)
  function Harness() {
    const [rows, change] = useState(
      new Map<string, InstanceModelInput>(
        ['first', 'second', 'last'].map((model_name) => [
          model_name,
          {
            model_name,
            model_types: ['chat'],
            max_tokens: 8192,
            is_tools: false,
          },
        ]),
      ),
    )
    return (
      <DiscoverySelection
        selected={rows}
        changeSelection={change}
        pending={false}
      />
    )
  }
  try {
    await act(async () => root.render(<Harness />))
    const toggle = node.querySelector<HTMLButtonElement>(
      'button[aria-controls]',
    )!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(node.textContent).toContain('Provider charges may apply')
    await act(async () => toggle.click())
    const list = document.getElementById(toggle.getAttribute('aria-controls')!)!
    expect(list.querySelectorAll('li')).toHaveLength(3)
    const remove = (name: string) =>
      node.querySelector<HTMLButtonElement>(
        `button[aria-label="Remove ${name} from selection"]`,
      )!
    await act(async () => remove('second').click())
    expect(document.activeElement).toBe(remove('last'))
    await act(async () => remove('last').click())
    expect(document.activeElement).toBe(remove('first'))
    await act(async () => remove('first').click())
    expect(document.activeElement).toBe(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(list.hidden).toBe(true)
  } finally {
    await act(async () => root.unmount())
    node.remove()
    vi.unstubAllGlobals()
  }
})
