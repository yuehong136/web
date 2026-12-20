import { lazy, Suspense, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye } from 'lucide-react'
import { isAttachmentId } from '@/api/document-files'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { usePreviewResource } from '@/hooks/use-preview-resource'
import { getFileType } from '@/lib/knowledge/preview-resource'
import type { RuntimeAttachment } from '../../features/runtime-workbench/types'
import { getAttachmentExt } from './download-runtime-attachment'

const DocumentPreview = lazy(async () => ({
  default: (await import('@/components/knowledge/document-preview'))
    .DocumentPreview,
}))

export function RuntimeAttachmentPreview({
  file,
}: {
  file: RuntimeAttachment
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = file.doc_id || file.docId
  const ext = getAttachmentExt(file)
  if (!isAttachmentId(id) || getFileType(file.name, ext) === 'unknown')
    return null
  const label = t('knowledge.preview.documentPreview')
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        ref={trigger}
        type="button"
        variant="ghost"
        size="icon"
        className="shrink-0"
        aria-label={`${label} ${file.name}`}
        title={label}
        onClick={() => setOpen(true)}
      >
        <Eye aria-hidden="true" className="size-icon-sm" />
      </Button>
      <DialogContent size="xl" modal returnFocusRef={trigger}>
        <DialogHeader className="pr-space-3xl">
          <DialogTitle className="truncate">{file.name}</DialogTitle>
        </DialogHeader>
        {open && (
          <div className="h-[70dvh] min-h-0 overflow-auto border-t border-line-subtle">
            <GeneratedDocument docId={id} docName={file.name} docType={ext} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function GeneratedDocument(props: {
  docId: string
  docName: string
  docType: string
}) {
  const { t } = useTranslation()
  const resource = usePreviewResource({ ...props, generatedAttachment: true })
  return (
    <Suspense fallback={<output>{t('knowledge.preview.loading')}</output>}>
      <DocumentPreview
        // Direct navigation cannot provide this private route's bearer token.
        resource={
          resource.kind === 'error' || resource.kind === 'unsupported'
            ? { ...resource, sourceUrl: '' }
            : resource
        }
        docName={props.docName}
        hideHeader
      />
    </Suspense>
  )
}
