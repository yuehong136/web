import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const artwork = vi.hoisted(() => ({
  cache: new Map<string, string>(),
  load: vi.fn<(slug: string) => Promise<string | undefined>>(),
}))

vi.mock('../renderer/header-art', () => ({
  headerArtSlug: (headerArt?: string) =>
    headerArt === 'none' ? undefined : headerArt || 'campus',
  getCachedHeaderArt: (slug: string) => artwork.cache.get(slug),
  loadHeaderArt: artwork.load,
}))

import { useHeaderArt } from '../use-header-art'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

describe('useHeaderArt', () => {
  let container: HTMLDivElement
  let root: Root
  let current: ReturnType<typeof useHeaderArt>

  function Probe({ name }: { name?: string }) {
    current = useHeaderArt(name)
    return null
  }
  const show = (name?: string) => act(() => root.render(<Probe name={name} />))

  beforeEach(() => {
    artwork.cache.clear()
    artwork.load.mockReset()
    container = document.createElement('div')
    root = createRoot(container)
  })
  afterEach(() => act(() => root.unmount()))

  it('is settled without an image when the report shows none', async () => {
    await show('none')
    expect(current).toEqual({ art: undefined, settled: true })
    expect(artwork.load).not.toHaveBeenCalled()
  })

  it('is settled on first render with an image that was loaded before', async () => {
    artwork.cache.set('campus', 'data:campus')
    artwork.load.mockResolvedValue('data:campus')
    const seen: ReturnType<typeof useHeaderArt>[] = []
    function Recorder() {
      seen.push(useHeaderArt(undefined))
      return null
    }
    await act(() => root.render(<Recorder />))
    expect(seen[0]).toEqual({ art: 'data:campus', settled: true })
  })

  it('settles once the image arrives', async () => {
    let deliver: (art: string) => void = () => {}
    artwork.load.mockImplementation(
      () =>
        new Promise((resolve) => {
          deliver = resolve
        }),
    )
    await show('medical')
    expect(current).toEqual({ art: undefined, settled: false })

    await act(async () => deliver('data:medical'))
    expect(current).toEqual({ art: 'data:medical', settled: true })
  })

  it('keeps the previous image until the next one arrives', async () => {
    let deliver: (art: string) => void = () => {}
    artwork.load.mockImplementation((slug) =>
      slug === 'medical'
        ? Promise.resolve('data:medical')
        : new Promise((resolve) => {
            deliver = resolve
          }),
    )
    await show('medical')
    expect(current).toEqual({ art: 'data:medical', settled: true })

    await show('tourism')
    expect(current).toEqual({ art: 'data:medical', settled: false })

    await act(async () => deliver('data:tourism'))
    expect(current).toEqual({ art: 'data:tourism', settled: true })
  })

  it('settles without an image when loading fails', async () => {
    artwork.load.mockRejectedValue(new Error('offline'))
    await show('medical')
    expect(current).toEqual({ art: undefined, settled: true })
  })
})
