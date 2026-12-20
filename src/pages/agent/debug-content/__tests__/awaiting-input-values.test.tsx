import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { BeginQuery } from '../../types'
import DebugContent from '..'

it('submits the pause form with the server-provided values and numeric types', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const submit = vi.fn()
  const fields: BeginQuery[] = [
    { key: 'data', type: 'object', value: { nested: [true, 0] } },
    { key: 'rows', type: 'object', value: [{ id: 1 }] },
    { key: 'count', type: 'number', value: 0 },
    { key: 'ratio', type: 'float', value: 2.5 },
    { key: 'accepted', type: 'boolean', value: false },
    { key: 'note', type: 'line', value: 'Resume here' },
  ].map((field) => ({ ...field, name: field.key, optional: false }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  try {
    await act(async () =>
      root.render(
        <DebugContent prefillValues parameters={fields} ok={submit} />,
      ),
    )
    expect(
      Array.from(
        container.querySelectorAll<HTMLInputElement>('input[type=number]'),
      ).map(({ value }) => value),
    ).toEqual(['0', '2.5'])
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('button[type=submit]')!
        .click(),
    )
    expect(submit).toHaveBeenCalledExactlyOnceWith(fields)
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})
