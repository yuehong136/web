import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { DocumentImage, DocumentImagePreviewProvider } from '../document-image'

const viewer = vi.hoisted(() => ({
  requested: vi.fn(),
  download: Promise.withResolvers<void>(),
}))
vi.mock('../document-image-viewer', async (loadOriginal) => {
  viewer.requested()
  await viewer.download.promise
  return loadOriginal()
})

// Exercise a cold chunk independently of the authenticated fetch and lease tests.
vi.mock('@/hooks/use-document-image', () => ({
  useDocumentImageEpoch: () => 1,
  useDocumentImage: (source: { imageId: string } | null) =>
    source ? { objectUrl: `blob:${source.imageId}` } : { isLoading: true },
}))

it('warms the viewer only for a previewable blob and can cancel opening during download', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const render = (id: string | null, preview: boolean) =>
    act(async () =>
      root.render(
        <DocumentImagePreviewProvider resetKey="page">
          <DocumentImage
            source={id ? { kind: 'dataset', imageId: id } : null}
            alt="Figure"
            preview={preview}
          />
        </DocumentImagePreviewProvider>,
      ),
    )
  try {
    await render(null, true)
    await render('thumbnail', false)
    expect(host.querySelector('img')?.src).toBe('blob:thumbnail')
    expect(viewer.requested).not.toHaveBeenCalled()

    await render('first', true)
    await vi.waitFor(() => expect(viewer.requested).toHaveBeenCalledOnce())
    const button = host.querySelector('button')!
    expect(button.querySelector('img')?.src).toBe('blob:first')
    await act(async () => button.click())
    await act(async () => {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
      expect(button.dispatchEvent(event)).toBe(false)
    })
    await act(async () => {
      viewer.download.resolve()
      await vi.dynamicImportSettled()
    })
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).toBeNull()
    await act(async () => button.click())
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).not.toBeNull()
    await render(null, true)
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).toBeNull()
    await render('replacement', true)
    expect(host.querySelector('img')?.src).toBe('blob:replacement')
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).toBeNull()
    expect(viewer.requested).toHaveBeenCalledOnce()
  } finally {
    viewer.download.resolve()
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
