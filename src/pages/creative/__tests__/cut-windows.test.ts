import { expect, it } from 'vitest'
import type { Delta } from '@/api/creative-team'
import { cutWindows, withHandles } from '../cut-windows'
import { createScreen, notePayload } from '../screening-model'

const clip = (
  before: number | null,
  old_frames: number,
  after: number | null,
  frames: number,
): Delta['items'][number] => ({
  id: 'clip',
  title: '',
  flags: [],
  before,
  old_frames,
  after,
  frames,
})
it('finds the six changed frames on both sides of a roll, once', () => {
  const windows = cutWindows([clip(0, 78, 0, 84), clip(78, 72, 84, 66)], 222)
  expect(windows).toEqual([{ start: 78, end: 84 }])
  expect(withHandles(windows[0], 222)).toEqual({ start: 66, end: 96 })
  expect(cutWindows([clip(0, 84, 0, 78), clip(84, 66, 78, 72)], 222)).toEqual(
    windows,
  )
})
it('preserves unchanged gaps, ignores same-timing edits and stays within the playable reel', () => {
  expect(
    cutWindows(
      [
        clip(60, 4, 30, 6),
        clip(0, 5, 0, 5),
        clip(72, 20, null, 0),
        clip(null, 0, 0, 7),
      ],
      62,
    ),
  ).toEqual([
    { start: 0, end: 7 },
    { start: 30, end: 36 },
    { start: 60, end: 62 },
  ])
  expect(cutWindows([clip(4, 14, 7, 6)], 20)).toEqual([
    { start: 4, end: 7 },
    { start: 13, end: 18 },
  ])
  expect(withHandles({ start: 3, end: 12 }, 13)).toEqual({ start: 0, end: 13 })
})
it('keeps the original annotation window and cancels roll preview on a manual seek', () => {
  const s = createScreen(120)
  const { seek, mark, preview, toggle } = s.getState()
  seek(8)
  mark('in')
  seek(16)
  mark('out')
  s.setState({ body: 'hold', loop: true })
  const spot = { start: 37, end: 68 }
  preview(spot)
  expect(s.getState()).toMatchObject({ frame: 37, spot, playing: true })
  expect(notePayload(s.getState(), false)).toMatchObject({
    start: 8,
    end: 17,
    body: 'hold',
  })
  seek(40)
  expect(s.getState()).toMatchObject({
    frame: 40,
    spot: null,
    playing: false,
    loop: true,
  })
  toggle()
  expect(s.getState()).toMatchObject({ frame: 8, spot: null, playing: true })
})
