import { act } from 'react'
import { t } from 'i18next'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Screening } from '@/api/creative-reviews'
import { ScreeningPlayer } from '../screening-player'
import { createScreen, notePayload, type ScreenStore } from '../screening-model'

function film(id: string, frames: number, kind: Screening['kind'] = 'review') {
  const screen: Screening = {
    id,
    number: id === 'a' ? 1 : 2,
    revision_id: id,
    width: 1280,
    height: 720,
    title: id,
    frames,
    kind,
    serial: 1,
    state: 'open',
    created_at: 'now',
    updated_at: 'now',
  }
  return { name: id, source: 'blob:' + id, screen }
}

let host: HTMLDivElement, root: Root, store: ScreenStore
const play = vi.fn(() => Promise.resolve())
const pause = vi.fn()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause)
  vi.spyOn(HTMLMediaElement.prototype, 'duration', 'get').mockReturnValue(4)
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  store = createScreen(96)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  play.mockClear()
  pause.mockClear()
})
const show = (other = true, kind: Screening['kind'] = 'review') =>
  act(async () =>
    root.render(
      <ScreeningPlayer
        key={other ? 'a' : undefined}
        store={store}
        reel={film('b', 96, kind)}
        other={other ? film('a', 48, kind) : undefined}
        edit
        choose={() => {}}
        focusNote={() => {}}
        roots={[]}
      />,
    ),
  )
const players = () => Array.from(host.querySelectorAll('video'))
const mutes = () => players().map((p) => p.muted)
const mix = (n: number) =>
  act(async () => {
    const options = host.querySelectorAll<HTMLButtonElement>(
      '.rv-mixes [role="radio"]',
    )
    options[n].click()
  })
const silence = () =>
  act(async () =>
    host
      .querySelector<HTMLButtonElement>(
        'button[aria-label="' +
          t(store.getState().muted ? 'creative.unmute' : 'creative.mute') +
          '"]',
      )!
      .click(),
  )

it('switches only the sound while comparing, preserving the clocks, B note and preview loop', async () => {
  await show()
  expect(mutes()).toEqual([true, false])
  await act(async () =>
    store.setState({ body: 'trim', range: { start: 4, end: 10 } }),
  )
  await act(async () => store.getState().preview({ start: 18, end: 43 }))
  const pair = players()
  const cursor = pair.map((p) => p.currentTime)
  const note = notePayload(store.getState(), false)
  const serial = store.getState().serial
  play.mockClear()
  pause.mockClear()
  await mix(0)
  expect(mutes()).toEqual([false, true])
  expect(players()).toEqual(pair)
  expect(players().map((p) => p.currentTime)).toEqual(cursor)
  expect(store.getState()).toMatchObject({
    frame: 18,
    playing: true,
    spot: { start: 18, end: 43 },
    serial,
  })
  await mix(1)
  expect(mutes()).toEqual([true, false])
  expect(notePayload(store.getState(), false)).toEqual(note)
  expect(play).not.toHaveBeenCalled()
  expect(pause).not.toHaveBeenCalled()
})

it('keeps silence through selection changes and reopening comparison, and resets the source to B', async () => {
  await show()
  await silence()
  await mix(0)
  expect(mutes()).toEqual([true, true])
  await show(false)
  expect(mutes()).toEqual([true])
  expect(host.querySelector('.rv-mixes')).toBeNull()
  await show()
  expect(mutes()).toEqual([true, true])
  await silence()
  expect(mutes()).toEqual([true, false])
})

it('leaves A silent past its out point and restores the chosen source on seeking back', async () => {
  await show()
  await mix(0)
  await act(async () => store.getState().seek(48))
  expect(mutes()).toEqual([true, true])
  expect(host.querySelector('.rv-end')?.textContent).toBe(
    t('creative.rvAudioEnded'),
  )
  await act(async () => store.getState().seek(47))
  expect(mutes()).toEqual([false, true])
  expect(host.querySelector('.rv-end')).toBeNull()
  await act(async () => store.getState().seek(63))
  await mix(1)
  expect(mutes()).toEqual([true, false])
  expect(host.querySelector('.rv-end')?.textContent).toBe(
    t('creative.rvPastEnd'),
  )
})

it('has no audio switch on a single delivery or two stills', async () => {
  await show(false)
  expect(mutes()).toEqual([false])
  expect(host.querySelector('.rv-mixes')).toBeNull()
  await show(true, 'board')
  expect(mutes()).toEqual([])
  expect(host.querySelector('.rv-mixes')).toBeNull()
})
