import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setAppearance } from '@/themes'
import { ComposerEntrance } from '../composer-entrance'
import { readComposerOrigin, type ComposerOrigin } from '../composer-origin'

let root: Root
let host: HTMLDivElement
let played: { element: Element; keyframes: unknown; timing: unknown }[]
beforeEach(() => {
  // jsdom has no Web Animations. Keeps what the browser would be asked to play.
  played = []
  Element.prototype.animate = function (keyframes, timing) {
    played.push({ element: this, keyframes, timing })
    return { cancel: () => undefined } as Animation
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  setAppearance({ motion: 'system' })
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.unstubAllGlobals()
})

it('reads where the welcome composer is and whether the draft has focus', () => {
  expect(readComposerOrigin(null)).toBeNull()
  const frame = document.createElement('div')
  const draft = document.createElement('textarea')
  frame.append(draft)
  host.append(frame)
  expect(readComposerOrigin(frame)).toEqual({ top: 0, focused: false })
  draft.focus()
  expect(readComposerOrigin(frame)).toEqual({ top: 0, focused: true })
})

it('hands focus to the docked composer once, only when the draft had it', async () => {
  const focus = vi.fn()
  const target = createRef<{ focus: () => void }>()
  ;(target as { current: { focus: () => void } }).current = { focus }
  const render = (origin: ComposerOrigin | null) =>
    act(async () =>
      root.render(
        <ComposerEntrance origin={origin} focusTarget={target}>
          <p>composer</p>
        </ComposerEntrance>,
      ),
    )
  await render(null)
  expect(focus).not.toHaveBeenCalled()
  expect(host.querySelector('[data-composer-entrance]')?.textContent).toBe(
    'composer',
  )

  const origin = { top: 240, focused: true }
  await render(origin)
  await render(origin)
  expect(focus).toHaveBeenCalledTimes(1)
})

it('leaves focus alone when the draft did not have it', async () => {
  const focus = vi.fn()
  const target = { current: { focus } }
  await act(async () =>
    root.render(
      <ComposerEntrance
        origin={{ top: 240, focused: false }}
        focusTarget={target}
      >
        <p>composer</p>
      </ComposerEntrance>,
    ),
  )
  expect(focus).not.toHaveBeenCalled()
})

it('springs from the welcome position to its own, once, and leaves the timing to the browser', async () => {
  const render = (origin: ComposerOrigin | null) =>
    act(async () =>
      root.render(
        <ComposerEntrance origin={origin}>
          <p>composer</p>
        </ComposerEntrance>,
      ),
    )
  const origin = { top: 240, focused: false }
  // jsdom lays nothing out, so the docked composer itself sits at 0.
  await render(origin)
  await render(origin)
  await render({ top: 90, focused: false })
  const docks = played.filter(({ element }) =>
    element.matches('[data-composer-entrance]'),
  )
  expect(docks).toHaveLength(1)
  expect(docks[0]?.keyframes).toEqual({
    transform: ['translateY(240px)', 'none'],
  })
  // The spring itself, sampled into a CSS easing.
  expect(docks[0]?.timing).toMatchObject({
    easing: expect.stringMatching(/^linear\(0, /),
  })
})

it.each([
  ['with reduced motion', 240, 'reduced'],
  ['when it is already in place', 0.4, 'full'],
] as const)('does not move %s', async (_, top, motion) => {
  await act(async () => setAppearance({ motion }))
  await act(async () =>
    root.render(
      <ComposerEntrance origin={{ top, focused: false }}>
        <p>composer</p>
      </ComposerEntrance>,
    ),
  )
  expect(
    played.filter(({ element }) => element.matches('[data-composer-entrance]')),
  ).toEqual([])
})
