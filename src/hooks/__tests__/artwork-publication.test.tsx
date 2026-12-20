import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { imageArtworks, type ArtworkDetail } from '@/api/image-artworks'
import { imageGenerations, type ImageBatch } from '@/api/image-generations'
import { artworkKeys, refreshPublishedWorks } from '@/hooks/artwork-keys'
import { useWork } from '@/hooks/use-artwork-request'
import { useImageGallery } from '@/hooks/use-image-generation-request'

const work = 'a'.repeat(32)
const ready = {
  state: 'succeeded',
  id: 'b'.repeat(32),
  artwork: {
    id: work,
    version_ids: ['c'.repeat(32)],
    link_state: 'ready',
  },
} as ImageBatch

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('refreshes a mounted branch on paid completion even when all older thumbnails are ready', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 300000, retry: false } },
  })
  const before = {
    id: work,
    version_count: 1,
    versions: { items: [{ thumbnail_file_id: 'ready' }] },
  } as ArtworkDetail
  const read = vi
    .spyOn(imageArtworks, 'detail')
    .mockResolvedValueOnce(before)
    .mockResolvedValue({ ...before, version_count: 2 })
  vi.spyOn(imageGenerations, 'list').mockResolvedValue({
    items: [
      { ...ready, artwork: { ...ready.artwork!, link_state: 'pending' } },
    ],
    next_cursor: null,
  })
  vi.spyOn(imageGenerations, 'detail').mockResolvedValue(ready)
  function Composer() {
    const { data } = useWork(work)
    useImageGallery()
    return <span>{data?.version_count}</span>
  }
  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <Composer />
        </QueryClientProvider>,
      )
    })
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(host.textContent).toBe('2')
    })
    expect(read).toHaveBeenCalledTimes(2)
    expect(imageGenerations.detail).toHaveBeenCalledOnce()
  } finally {
    await act(async () => root.unmount())
    client.clear()
  }
})

it('only invalidates the linked owner’s mutable summaries and version pages', () => {
  const client = new QueryClient()
  const update = [
    artworkKeys.work('owner', work),
    artworkKeys.versions('owner', work, 'parent'),
    artworkKeys.list('owner', { favorite: true }),
  ]
  const keep = [
    artworkKeys.work('elsewhere', work),
    artworkKeys.work('owner', 'unrelated'),
    artworkKeys.version('owner', work, 'previous'),
    artworkKeys.preview('owner', work, 'previous', 'layer', 'slot', 0),
  ]
  for (const key of [...update, ...keep]) client.setQueryData(key, {})
  refreshPublishedWorks(client, 'owner', [ready])
  for (const key of update)
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  for (const key of keep)
    expect(client.getQueryState(key)?.isInvalidated).toBe(false)
  client.clear()
})
