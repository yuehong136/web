import { useTranslation } from 'react-i18next'
import { DropzoneArt } from '@/components/ui/file-uploader/dropzone-art'
import '@/components/ui/file-uploader/dropzone.css'
import './page-drop-overlay.css'
import { UPLOAD_MAX_COUNT } from './upload-rules'

/** Says where files being dragged over the page will go. */
export function PageDropOverlay({
  count,
  target,
}: {
  /** Files being dragged; 0 hides the overlay. */
  count: number
  /** The knowledge base's name. */
  target?: string
}) {
  const { t } = useTranslation()
  const state = count ? 'over' : 'idle'
  return (
    <div
      aria-hidden="true"
      data-slot="page-drop-overlay"
      data-state={state}
      className="page-drop-overlay dropzone"
    >
      <div className="dropzone-body flex flex-col items-center gap-space-base text-center">
        <DropzoneArt mode="files" state={state} count={count} />
        <p className="text-base font-semibold text-accent-fg">
          {target
            ? t('knowledge.uploads.drop.into', { name: target })
            : t('knowledge.uploads.drop.title')}
        </p>
        <p className="text-sm text-fg-muted">
          {t('knowledge.uploads.drop.hint', { limit: UPLOAD_MAX_COUNT })}
        </p>
      </div>
    </div>
  )
}
