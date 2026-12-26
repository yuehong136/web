import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { useDocumentImage } from '@/hooks/use-document-image'
import { SelectionWorkspace } from './selection-workspace'

interface SelectionEditorProps {
  fileId: string
  initialMaskId?: string
  onConfirm: (file: File) => Promise<void>
  onClose: () => void
}

export function SelectionEditor({
  fileId,
  initialMaskId,
  onConfirm,
  onClose,
}: SelectionEditorProps) {
  const { t } = useTranslation()
  const image = useDocumentImage({ kind: 'runtime', fileId })
  const mask = useDocumentImage(
    initialMaskId ? { kind: 'runtime', fileId: initialMaskId } : null,
  )
  const [saving, setSaving] = useState(false)

  return (
    <ModalRoot
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <ModalContent className="flex h-[min(90dvh,54rem)] max-w-5xl flex-col max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none">
        <header className="flex items-start justify-between gap-space-sm px-space-lg py-space-md">
          <div>
            <ModalTitle className="text-base font-semibold">
              {t('common.imageEditor.title')}
            </ModalTitle>
            <ModalDescription className="mt-space-xs text-sm text-fg-muted">
              {t('common.imageEditor.hint')}
            </ModalDescription>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={saving}
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X />
          </Button>
        </header>
        {image.objectUrl && (!initialMaskId || mask.objectUrl) ? (
          <SelectionWorkspace
            key={image.objectUrl + mask.objectUrl}
            baseUrl={image.objectUrl}
            maskUrl={mask.objectUrl}
            onConfirm={onConfirm}
            onClose={onClose}
            saving={saving}
            setSaving={setSaving}
          />
        ) : (
          <output className="flex flex-1 items-center justify-center gap-space-md text-sm text-fg-muted">
            {image.isLoading || mask.isLoading ? (
              t('common.documentImage.loading')
            ) : (
              <>
                {t('common.documentImage.unavailable')}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!image.objectUrl) image.retry()
                    if (initialMaskId && !mask.objectUrl) mask.retry()
                  }}
                >
                  {t('common.retry')}
                </Button>
              </>
            )}
          </output>
        )}
      </ModalContent>
    </ModalRoot>
  )
}
