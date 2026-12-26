import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ImageBatch } from '@/api/image-generations'
import { formatElapsed } from '@/hooks/use-elapsed'
import type { ArtworkActions } from '@/pages/images/artwork'
import { BatchTiles } from '@/pages/images/batch-tiles'
import { Gallery } from '@/pages/images/gallery'
import {
  requestedRatio,
  reservesTiles,
  tileCount,
} from '@/pages/images/pending-batch'
import { ReferenceDrop } from '@/pages/images/reference-drop'
import type { Drawing } from '@/pages/images/use-drawing'

vi.mock('@/hooks/use-document-image', () => ({
  useDocumentImage: (source: { fileId: string } | null) => ({
    objectUrl:
      source && source.fileId !== 'gone' ? 'blob:' + source.fileId : null,
    error: source?.fileId === 'gone' ? new Error('gone') : null,
  }),
}))
vi.mock('@/hooks/use-image-generation-request', () => ({
  useSaveImageBatch: () => ({}),
  useRemoveImageBatch: () => ({}),
}))
vi.mock('@/pages/images/image-model-catalog', () => ({
  ImageModelCatalog: () => null,
}))
vi.mock('@/pages/images/batch-usage', () => ({ BatchUsage: () => null }))

const NOW = Date.parse('2026-07-08T13:02:05Z')
const batch = (extra: Partial<ImageBatch> = {}) =>
  ({
    id: 'one',
    model_id: 'm',
    model_name: 'standard',
    provider: 'OpenAI',
    source: 'studio',
    saved: true,
    prompt: 'a lake',
    params: { n: 2, size: '1536x1024' },
    image_ids: ['reference'],
    state: 'running',
    error_code: null,
    created_at: '2026-07-08T13:00:00Z',
    images: [],
    ...extra,
  }) as unknown as ImageBatch
const image = (id: string) => ({
  id,
  url: '/' + id,
  name: id + '.png',
  size: 75,
  mime_type: 'image/png' as const,
  width: 1536,
  height: 1024,
})
const hold = vi.fn()
const reuse = vi.fn()
const actions = {
  hold,
  drawing: {
    refs: [],
    max: 5,
    disabled: false,
    limits: { max: 5, masked: 5 },
    reuse,
  },
} as unknown as ArtworkActions

let root: Root, host: HTMLDivElement
const render = (value: ImageBatch) =>
  act(async () =>
    root.render(
      <MemoryRouter>
        <BatchTiles batch={value} actions={actions} />
      </MemoryRouter>,
    ),
  )
const covers = () => [...host.querySelectorAll<HTMLElement>('.drawing-cover')]
const fire = (target: Element, event: Event) =>
  act(async () => target.dispatchEvent(event))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval'] })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('reads the shape and the number of tiles from the request', () => {
  const ratio = (params: ImageBatch['params']) => requestedRatio({ params })
  expect(ratio({ size: '1536x1024' })).toBe(1.5)
  expect(ratio({ size: '1280*720' })).toBeCloseTo(16 / 9)
  expect(ratio({ aspect_ratio: '9:16', size: '2K' })).toBe(0.5625)
  expect(ratio({ width: 800, height: 400, size: '1024x1024' })).toBe(2)
  for (const params of [{}, { size: 'auto' }, { size: '4K' }, { size: '0x9' }])
    expect(ratio(params)).toBeUndefined()
  expect(tileCount(batch())).toBe(2)
  expect(tileCount(batch({ params: {} }))).toBe(1)
  expect(tileCount(batch({ params: { n: 900 } }))).toBe(16)
})

it('reserves places only for pictures that are certainly being drawn', () => {
  expect(reservesTiles(batch())).toBe(true)
  expect(reservesTiles(batch({ state: 'queued' }))).toBe(true)
  for (const state of ['succeeded', 'failed', 'unknown'] as const)
    expect(reservesTiles(batch({ state }))).toBe(false)
  expect(reservesTiles(batch({ params: { layer_decomposition: true } }))).toBe(
    false,
  )
  expect(
    reservesTiles(
      batch({ edit_candidate: {} } as unknown as Partial<ImageBatch>),
    ),
  ).toBe(false)
})

it('gives a batch being drawn its place in the gallery, not one in doubt', async () => {
  const batches = [
    batch(),
    batch({
      id: 'doubt',
      state: 'unknown',
      error_code: 'outcome_unknown',
      prompt: 'in doubt',
    }),
    batch({ id: 'old', state: 'succeeded', images: [image('a')] }),
  ]
  const drawing = {
    ...actions.drawing,
    gallery: { isSuccess: true },
    batches,
    studio: { importer: {} },
  } as unknown as Drawing
  await act(async () =>
    root.render(
      <MemoryRouter>
        <Gallery drawing={drawing} />
      </MemoryRouter>,
    ),
  )
  const grid = host.querySelector('.drawing-grid')!
  expect(host.querySelectorAll('.drawing-grid')).toHaveLength(1)
  expect(grid.querySelectorAll('.drawing-cover')).toHaveLength(3)
  expect(grid.firstElementChild?.querySelector('[role=timer]')).toBeTruthy()
  expect(grid.textContent).not.toContain('in doubt')
  expect(host.textContent).toContain('上游结果未知，可能已经计费。')
})

it('formats waiting time and never counts from the future', () => {
  expect(formatElapsed(42_900)).toBe('0:42')
  expect(formatElapsed(187_000)).toBe('3:07')
  expect(formatElapsed(3_729_000)).toBe('1:02:09')
  expect(formatElapsed(-5_000)).toBe('0:00')
})

it('keeps a place for every picture and says the state once', async () => {
  await render(batch())
  expect(host.querySelectorAll('article')).toHaveLength(1)
  expect(covers()).toHaveLength(2)
  expect(
    covers().map(
      (cover) =>
        cover.querySelector<HTMLElement>('.drawing-placeholder')?.style
          .aspectRatio,
    ),
  ).toEqual(['1.5 / 1', '1.5 / 1'])
  expect(host.querySelectorAll('.media-forming img')).toHaveLength(2)
  expect(
    host.querySelectorAll('.drawing-artwork:not([aria-hidden=true]) output'),
  ).toHaveLength(1)
  expect(host.querySelector('output')?.textContent).toBe('正在绘制…')
  expect(host.querySelector('[role=timer]')?.textContent).toBe('2:05')
  await act(async () => vi.advanceTimersByTime(3000))
  expect(host.querySelector('[role=timer]')?.textContent).toBe('2:08')
  expect(host.textContent).not.toContain('%')
})

it('brings each finished picture into focus over its own tile, once', async () => {
  await render(batch())
  const done = batch({ state: 'succeeded', images: [image('a'), image('b')] })
  await render(done)
  const [first, second] = covers()
  expect(first.dataset.forming).toBe('waiting')
  // The blurred reference stays until the picture is there.
  expect(first.querySelector<HTMLImageElement>('.media-forming img')?.src).toBe(
    'blob:reference',
  )
  const picture = first.querySelector('.drawing-cover-image')!
  await fire(picture, new Event('load'))
  expect(first.dataset.forming).toBe('focusing')
  expect(second.dataset.forming).toBe('waiting')
  // jsdom has no AnimationEvent, so React listens for the prefixed name there.
  for (const type of ['animationend', 'webkitAnimationEnd'])
    await fire(picture, new Event(type, { bubbles: true }))
  expect(first.dataset.forming).toBeUndefined()
  expect(first.querySelector('.media-forming')).toBeNull()
  await render({ ...done })
  expect(first.dataset.forming).toBeUndefined()
})

it('does not go on forming a picture that cannot be read', async () => {
  await render(batch())
  await render(batch({ state: 'succeeded', images: [image('gone')] }))
  const [cover] = covers()
  expect(cover.dataset.forming).toBeUndefined()
  expect(cover.querySelector('.media-forming')).toBeNull()
  expect(cover.textContent).toContain('重试图片')
})

it('just shows a batch that was finished before', async () => {
  await render(batch({ state: 'succeeded', images: [image('a')] }))
  expect(covers()[0].dataset.forming).toBeUndefined()
  expect(host.querySelector('.media-forming')).toBeNull()
})

function drag(type: string) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  return Object.assign(event, {
    dataTransfer: { setData: vi.fn(), effectAllowed: '', dropEffect: '' },
  })
}

it('drags a picture onto the composer as a reference, or says why not', async () => {
  await render(batch({ state: 'succeeded', images: [image('a')] }))
  await fire(host.querySelector('.drawing-cover-button')!, drag('dragstart'))
  expect(hold).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: 'a' }),
  )
  const [held] = hold.mock.calls[0]
  const add = vi.fn()
  const release = vi.fn()
  const composer = (refs: string[], max: number) =>
    act(async () =>
      root.render(
        <ReferenceDrop
          drawing={{ refs, max, disabled: false, add }}
          held={held}
          release={release}
        />,
      ),
    )
  const target = () => host.querySelector('.drawing-reference-drop')!

  await composer(['x', 'y'], 2)
  expect(target().textContent).toBe('此模型最多接受 2 张参考图。')
  await composer([], 0)
  expect(target().textContent).toBe('当前模型不支持参考图。')
  await composer(['a'], 5)
  expect(target().textContent).toBe('已添加')
  const refused = drag('dragover')
  await fire(target(), refused)
  expect(refused.defaultPrevented).toBe(false)
  await fire(target(), drag('drop'))
  expect(add).not.toHaveBeenCalled()

  await composer(['x'], 5)
  expect(target().textContent).toBe('拖到这里，用作参考图')
  const over = drag('dragover')
  await fire(target(), over)
  expect(over.defaultPrevented).toBe(true)
  expect(target().textContent).toBe('松开以添加参考图')
  await fire(target(), drag('drop'))
  expect(add).toHaveBeenCalledExactlyOnceWith(['a'], held.origin)
  expect(release).toHaveBeenCalledTimes(2)
})
