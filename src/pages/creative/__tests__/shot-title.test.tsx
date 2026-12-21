import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ShotTitle } from '../shot-title'

it('publishes valid titles before blur, ignores intermediate IME text and restores the initial title after clearing', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  function Edit() {
    const [title, update] = useState('Wide')
    return (
      <>
        <ShotTitle id="name" title={title} locked={false} update={update} />
        <output>{title}</output>
      </>
    )
  }
  try {
    await act(async () => root.render(<Edit />))
    const el = host.querySelector('input')!
    const title = () => host.querySelector('output')!.textContent
    const type = async (value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(el, value)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      })
    el.focus()
    await type('Wind ')
    expect(document.activeElement).toBe(el)
    expect(title()).toBe('Wind')
    await type(' ')
    expect(title()).toBe('Wide')
    el.dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    )
    await type('chen')
    expect(title()).toBe('Wide')
    await type('晨')
    await act(async () => {
      el.dispatchEvent(
        new CompositionEvent('compositionend', { bubbles: true }),
      )
    })
    expect(title()).toBe('晨')
    await act(async () => el.blur())
    expect(el.value).toBe('晨')
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
