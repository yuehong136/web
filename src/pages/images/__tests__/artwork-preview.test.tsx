import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ImageBatch } from '@/api/image-generations'
import type { ArtworkActions } from '@/pages/images/artwork'
import { artworkNeighbours, artworkStops } from '@/pages/images/artwork-order'
import { ArtworkPreview } from '@/pages/images/artwork-preview'

const held = vi.hoisted(() => new Set<string>())
vi.mock('@/hooks/use-document-image', async () => {
  const { useEffect } = await import('react')
  return {
    useDocumentImage: (source: { fileId: string } | null) => {
      const id = source?.fileId
      useEffect(() => {
        if (!id) return
        held.add(id)
        return () => void held.delete(id)
      }, [id])
      return { objectUrl: id ? 'blob:' + id : null }
    },
  }
})
vi.mock('@/components/knowledge/document-image', () => ({
  DocumentImage: () => null,
  DocumentImageFeedback: () => null,
}))

const image = (id: string) => ({
  id,
  url: '/' + id,
  name: id + '.png',
  size: 75,
  mime_type: 'image/png' as const,
})
const batch = (id: string, images: string[], extra: Partial<ImageBatch> = {}) =>
  ({
    id,
    model_id: 'm',
    model_name: 'standard',
    provider: 'OpenAI',
    source: 'studio',
    saved: true,
    prompt: 'prompt ' + id,
    params: {},
    image_ids: [],
    state: 'succeeded',
    created_at: '2026-07-08T13:00:00Z',
    images: images.map(image),
    ...extra,
  }) as unknown as ImageBatch
const batches = [
  batch('one', ['a1', 'a2']),
  batch('trial', ['t1'], {
    edit_candidate: {},
  } as unknown as Partial<ImageBatch>),
  batch('two', ['b1']),
  batch('three', ['c1']),
]

let root: Root, host: HTMLDivElement
const close = vi.fn()
const loadMore = vi.fn()

function Viewer({ start = 0 }) {
  const [at, setAt] = useState({ batch: batches[start], index: 0 })
  const actions = {
    drawing: {
      refs: [],
      max: 5,
      disabled: false,
      limits: { max: 5, masked: 5 },
    },
    preview: (batch: ImageBatch, index: number) => setAt({ batch, index }),
    close,
  } as unknown as ArtworkActions
  return (
    <ArtworkPreview
      {...at}
      actions={actions}
      stops={artworkStops(batches)}
      loadMore={loadMore}
    />
  )
}

const dialog = () => document.querySelector<HTMLElement>('[role=dialog]')!
const shown = () =>
  document.querySelector<HTMLImageElement>('.artwork-photo:not([hidden]) img')
const button = (name: string) =>
  dialog().querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!
const load = () =>
  act(async () => {
    for (const img of document.querySelectorAll('.artwork-photo img'))
      img.dispatchEvent(new Event('load'))
  })
async function show(start?: number) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Viewer key={start} start={start} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await act(async () => dialog().focus())
}
async function press(key: string, init: KeyboardEventInit = {}) {
  await act(async () =>
    (document.activeElement ?? dialog()).dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    ),
  )
  await load()
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(
    1200,
  )
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(
    800,
  )
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await show()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('orders candidates before the next work and leaves trials out', () => {
  const stops = artworkStops(batches)
  expect(stops.map((stop) => stop.batch.images[stop.index].id)).toEqual([
    'a1',
    'a2',
    'b1',
    'c1',
  ])
  expect(artworkNeighbours(stops, 'one', 0).previous).toBeUndefined()
  expect(artworkNeighbours(stops, 'one', 1).next?.batch.id).toBe('two')
  expect(artworkNeighbours(stops, 'gone', 0)).toEqual({})
})

it('goes through candidates, then works, holding only the picture ahead', async () => {
  // The next picture waits until this one is there.
  expect([...held]).toEqual(['a1'])
  await load()
  expect([...held]).toEqual(['a1', 'a2'])
  expect(shown()?.src).toBe('blob:a1')

  await press('ArrowRight')
  await press('ArrowRight')
  expect(shown()?.src).toBe('blob:b1')
  expect(held).toEqual(new Set(['b1', 'c1']))
  expect(dialog().querySelector('output.sr-only')?.textContent).toContain(
    'prompt two',
  )

  await press('ArrowLeft')
  expect(shown()?.src).toBe('blob:a2')
  expect(held).toEqual(new Set(['a2', 'a1']))
  expect(loadMore).not.toHaveBeenCalled()
})

it('stops at the ends without losing the focused button and asks for more', async () => {
  await load()
  expect(button('上一张').getAttribute('aria-disabled')).toBe('true')
  const next = button('下一张')
  next.focus()
  for (let step = 0; step < 5; step++) {
    await act(async () => next.click())
    await load()
  }
  expect(shown()?.src).toBe('blob:c1')
  expect(document.activeElement).toBe(next)
  expect(next.getAttribute('aria-disabled')).toBe('true')
  expect(loadMore).toHaveBeenCalledOnce()
})

it('asks for more when it opens on the last work', async () => {
  await show(3)
  await load()
  expect(shown()?.src).toBe('blob:c1')
  expect(loadMore).toHaveBeenCalledOnce()
})

it('straightens a turned picture with 0, like the button that names the key', async () => {
  await load()
  await act(async () => button('旋转图片').click())
  expect(shown()?.style.rotate).toBe('90deg')
  await press('0')
  expect(shown()?.style.rotate).toBe('0deg')
})

it('leaves modified arrows and keys from outside the dialog alone', async () => {
  await load()
  await press('ArrowRight', { altKey: true })
  await press('ArrowRight', { ctrlKey: true })
  expect(shown()?.src).toBe('blob:a1')
  await act(async () =>
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    ),
  )
  expect(shown()?.src).toBe('blob:a1')
})

it('copies the prompt', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', {
    ...navigator,
    clipboard: { writeText },
  })
  await act(async () => button('复制描述').click())
  expect(writeText).toHaveBeenCalledWith('prompt one')
  expect(button('已复制')).toBeTruthy()
})
