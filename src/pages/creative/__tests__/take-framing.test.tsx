import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { Revision } from '@/api/creative-document'
import { submission, type Subject } from '../direction'
import { createShoot, TakeSession } from '../shoot-store'
import { cropWindow, TakeFraming } from '../take-framing'

vi.mock('../preview-picture', () => ({ Picture: () => null }))
const source = {
  id: 'clip',
  name: 'Lan',
  length: 96,
  start: 0,
  clip: { fit: 'cover', in_frame: 7 },
  size: [720, 1280],
  asset: { kind: 'image', properties: { width: 1600, height: 900 } },
} as Subject

it('uses the excess dimension before applying the current zoom and focus', () => {
  const area = cropWindow(source, 650, { zoom: 140, x: 350, y: 400, at: 0 })!
  const fraction = 720 / 1280 / (1600 / 900)
  expect(area.horizontal).toBe(true)
  expect(area.x).toBeCloseTo((1 - fraction) * 0.65)
  expect(area.y).toBe(0)
  expect(area.left).toBeCloseTo(area.x + fraction * (1 - 1 / 1.4) * 0.35)
  expect(area.h).toBeCloseTo(1 / 1.4)
  expect(area.top).toBeCloseTo((1 - 1 / 1.4) * 0.4)
  const upright = {
    ...source,
    size: [1280, 720],
    asset: { ...source.asset, properties: { width: 720, height: 1280 } },
  } as Subject
  expect(cropWindow(upright, 1000)?.y).toBeCloseTo(1 - fraction)
  expect(cropWindow(upright, 0)?.y).toBe(0)
  expect(cropWindow({ ...source, size: [1280, 720] }, 850)).toBeUndefined()
  expect(
    cropWindow({ ...source, clip: { ...source.clip!, fit: 'contain' } }, 850),
  ).toBeUndefined()
})

it('only transmits a non-centred placement on the camera route', () => {
  const store = createShoot(source, 0, [])
  const request = (value: number, action: 'camera' | 'frame' | 'edit') =>
    submission(
      { ...store.getState(), crop: value },
      source,
      { id: 'rev' } as Revision,
      [],
      'en',
      action,
    )
  expect(request(735, 'camera').crop).toBe(735)
  expect(request(500, 'camera')).not.toHaveProperty('crop')
  expect(request(735, 'frame')).not.toHaveProperty('crop')
  expect(request(735, 'edit')).not.toHaveProperty('crop')
})
it('supports small and large keyboard movement without moving the playhead', async () => {
  const store = createShoot(source, 13, [])
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  function Pad() {
    const [crop, change] = useState(500)
    return (
      <TakeSession store={store}>
        <TakeFraming keys={store.getState().keys} crop={crop} change={change} />
      </TakeSession>
    )
  }
  try {
    await act(async () => root.render(<Pad />))
    const field = host.querySelector('input[type=range]') as HTMLInputElement
    const step = async (key: string, shiftKey = false) => {
      await act(async () => {
        field.dispatchEvent(
          new KeyboardEvent('keydown', {
            key,
            shiftKey,
            bubbles: true,
            cancelable: true,
          }),
        )
      })
      return field.valueAsNumber
    }
    expect(await step('ArrowRight')).toBe(510)
    expect(await step('ArrowRight', true)).toBe(610)
    expect(await step('End')).toBe(1000)
    expect(await step('ArrowRight')).toBe(1000)
    expect(await step('Home')).toBe(0)
    expect(store.getState().range.frame).toBe(13)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
