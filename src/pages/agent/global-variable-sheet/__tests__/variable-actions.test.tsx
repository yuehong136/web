import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import { setProductLanguage } from '@/locales/i18n'
import { GlobalVariableSheet } from '..'

const api = vi.hoisted(() => ({
  refetch: vi.fn(),
  saveGraph: vi.fn().mockResolvedValue(true),
  data: {
    title: 'Agent',
    dsl: {
      variables: {
        enabled: { type: 'boolean', value: false },
        count: { type: 'number', value: 0 },
      },
    },
  },
}))
vi.mock('../../hooks/use-fetch-data', () => ({ useFetchAgent: () => api }))
vi.mock('../../hooks/use-save-graph', () => ({ useSaveGraph: () => api }))

it('exposes distinct edit and delete buttons without requiring hover and preserves false and zero', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const restoreDom = installFloatingDom()
  await setProductLanguage('en-US')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const closeSheet = vi.fn()
  try {
    await act(async () =>
      root.render(<GlobalVariableSheet hideModal={closeSheet} />),
    )
    const control = (name: string) =>
      document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
    const edit = control('Edit variable enabled')
    const remove = control('Delete enabled')
    expect(edit.textContent).toContain('false')
    expect(control('Edit variable count').textContent).toContain('0')
    expect(edit.contains(remove)).toBe(false)
    expect(edit.tabIndex).toBe(0)
    expect(remove.tabIndex).toBe(0)
    await act(async () => {
      edit.focus()
      edit.click()
    })
    const name = document.querySelector<HTMLInputElement>(
      '#global-variable-form input[name="name"]',
    )!
    expect(name.value).toBe('enabled')
    expect(api.saveGraph).not.toHaveBeenCalled()
    await act(async () => {
      name.focus()
      name.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        }),
      )
    })
    expect(document.getElementById('global-variable-form')).toBeNull()
    expect(closeSheet).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(edit)
    await act(async () => {
      remove.focus()
      remove.click()
    })
    expect(api.saveGraph).toHaveBeenCalledExactlyOnceWith('Agent', {
      globalVariables: expect.any(Function),
    })
    // Made from the variables there are when the save goes out.
    const { globalVariables } = api.saveGraph.mock.calls[0][1]
    expect(
      globalVariables({
        ...api.data.dsl.variables,
        added: { type: 'string', value: 'meanwhile' },
      }),
    ).toEqual({
      count: expect.objectContaining({ name: 'count', value: 0 }),
      added: expect.objectContaining({ name: 'added', value: 'meanwhile' }),
    })
    expect(api.refetch).toHaveBeenCalledTimes(1)
    expect(document.getElementById('global-variable-form')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    restoreDom()
    host.remove()
    vi.unstubAllGlobals()
  }
})
