import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { PencilLine } from 'lucide-react'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { OpenImageComposer } from '@/pages/home/utils/chat-images'

export function ChatImageAnswer({
  images,
  id,
}: {
  images: string[]
  id: string
}) {
  const { t } = useTranslation()
  const open = useContext(OpenImageComposer)
  return (
    <DocumentImagePreviewProvider resetKey={id}>
      <div className="grid gap-space-md">
        {images.map((fileId, index) => (
          <figure
            key={fileId}
            className="grid justify-items-start gap-space-xs"
          >
            <DocumentImage
              source={{ kind: 'runtime', fileId }}
              alt={t('home.images.result', { number: index + 1 })}
              preview
              className="max-h-96 max-w-full rounded-radius-lg object-contain"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!open}
              onClick={() => open?.({ reference: fileId })}
            >
              <PencilLine aria-hidden="true" />
              {t('home.images.edit')}
            </Button>
          </figure>
        ))}
      </div>
    </DocumentImagePreviewProvider>
  )
}
