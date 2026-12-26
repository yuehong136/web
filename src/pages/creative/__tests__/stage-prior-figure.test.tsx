import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { emptyTake } from '@/pages/creative/stage/curves'
import { usePriorFigure } from '@/pages/creative/stage/prior-figure'
import { readActor, type ActorSkin } from '@/pages/creative/stage/skin'

vi.mock('@/pages/creative/stage/skin', () => ({ readActor: vi.fn() }))
const load = vi.mocked(readActor)
const now = { ...emptyTake(24), rig: 'lan/2' }
const before = { ...now, rig: 'lan/1' }
const skin = () => ({ destroy: vi.fn() }) as unknown as ActorSkin
const beside = vi.fn<(skin?: ActorSkin) => void>()
const viewport = { current: { beside } }
let root: Root
function Probe({ reference }: { reference?: typeof now }) {
  const stage = { take: now, reference, config: undefined }
  const { state, retry } = usePriorFigure('p', stage, viewport, 'scene')
  return (
    <button type="button" onClick={retry}>
      {state}
    </button>
  )
}
const page = document.createElement('div')
const show = (reference?: typeof now) =>
  act(async () => root.render(<Probe reference={reference} />))
beforeEach(async () => {
  load.mockReset()
  beside.mockReset()
  root = createRoot(page)
  await show()
})
afterEach(() => act(async () => root.unmount()))

it('loads a second figure only for a version another figure played, and lets it go afterwards', async () => {
  await show({ ...now })
  expect(page.textContent).toBe('ready')
  expect(load).not.toHaveBeenCalled()
  const other = skin()
  load.mockResolvedValue(other)
  await show(before)
  expect(page.textContent).toBe('ready')
  expect(beside.mock.calls).toEqual([[other]])
  await show()
  expect(beside.mock.calls).toEqual([[other], []])
  expect(load).toHaveBeenCalledTimes(1)
})
it('says so when the figure cannot be loaded, and tries again on request', async () => {
  load.mockRejectedValueOnce(new Error('performance_asset_changed'))
  await show(before)
  expect(page.textContent).toBe('failed')
  const other = skin()
  load.mockResolvedValueOnce(other)
  await act(async () => page.querySelector('button')!.click())
  expect(page.textContent).toBe('ready')
  expect(beside).toHaveBeenLastCalledWith(other)
})
it('waits for the figure, and throws a late one away once the comparison has ended', async () => {
  let arrive: (skin: ActorSkin) => void = () => {}
  load.mockReturnValue(new Promise((done) => (arrive = done)))
  await show(before)
  expect(page.textContent).toBe('loading')
  await show()
  const late = skin()
  await act(async () => arrive(late))
  expect(late.destroy).toHaveBeenCalled()
  expect(beside).not.toHaveBeenCalledWith(late)
})
