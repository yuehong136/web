import { lazyPanel } from '@/components/ui/lazy-panel'

const NOTHING = <></>
/** Where the dock would be, for the message that its code did not load. */
const CORNER = 'fixed right-space-lg bottom-space-lg z-30'

export const UploadDock = lazyPanel(
  async () => ({ default: (await import('./upload-dock')).UploadDock }),
  NOTHING,
  CORNER,
)

export const DocumentUploadModal = lazyPanel(
  async () => ({
    default: (await import('../documents/document-upload-modal'))
      .DocumentUploadModal,
  }),
  NOTHING,
  CORNER,
)

/** Fetches what an upload shows ahead of the first one, so it opens at once. */
export const preloadUploads = () => {
  void DocumentUploadModal.preload()
  void UploadDock.preload()
}
