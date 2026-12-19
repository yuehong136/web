import { lazy, Suspense, useCallback, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { FileText, X } from 'lucide-react'
import { readSharedThumbnail, readSharedPreview } from '@/api/shared-documents'
import type { SharedRun } from '@/api/document-images'
import { DocumentImage } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalTitle,
  ModalTrigger,
  ModalClose,
  ModalContent,
} from '@/components/ui/modal-primitives'
import { IsolatedLocaleBoundary } from '@/locales/locale-boundary'
import { previewErrorMessageKey } from '@/lib/knowledge/preview-error'
import { usePreviewResource } from '@/hooks/use-preview-resource'
import type { OriginalSource } from './reference-meta'

const DocumentPreview = lazy(() =>
  import('@/components/knowledge/document-preview').then((m) => ({
    default: m.DocumentPreview,
  })),
)

interface Props {
  source: Extract<OriginalSource, { kind: 'document' }>
  shared: SharedRun & { visit: string }
  imageId?: string
}

function SharedDocument({
  source,
  shared,
  retry,
}: Pick<Props, 'source' | 'shared'> & { retry: () => void }) {
  const { t } = useTranslation()
  const loadBlob = useCallback(
    (signal: AbortSignal) =>
      readSharedPreview(source.documentId, shared.betaToken, signal),
    [source.documentId, shared.betaToken],
  )
  const resource = usePreviewResource({
    docId: source.documentId,
    docName: source.documentName,
    loadBlob,
  })
  if (resource.kind === 'unsupported')
    return (
      <p className="p-space-md text-sm text-fg-muted">
        {t('knowledge.preview.unsupported')}
      </p>
    )
  if (resource.kind === 'error')
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center gap-space-md p-space-md"
      >
        <p>
          {t(
            previewErrorMessageKey(
              resource.category === 'session-expired'
                ? 'forbidden'
                : resource.category,
            ),
          )}
        </p>
        <Button variant="outline" onClick={retry}>
          {t('common.retry')}
        </Button>
      </div>
    )
  // A renderer's error state must never offer a direct URL as a fallback.
  return (
    <Suspense fallback={<output>{t('common.loading')}</output>}>
      <DocumentPreview
        resource={{ ...resource, sourceUrl: '' }}
        docName={source.documentName}
        hideHeader
      />
    </Suspense>
  )
}

export function SharedReferencePreview({ source, shared, imageId }: Props) {
  const { t, i18n } = useTranslation()
  const [attempt, retry] = useState(0)
  const { data: thumbnail } = useQuery({
    queryKey: ['shared-thumbnail', shared.visit, source.documentId],
    queryFn: ({ signal }) =>
      readSharedThumbnail(source.documentId, shared.betaToken, signal),
    enabled: !imageId,
    retry: false,
    gcTime: 0,
  })
  const id = imageId || thumbnail?.imageId
  return (
    <div className="flex flex-col items-start gap-space-sm">
      {id ? (
        <DocumentImage
          source={{ kind: 'dataset', imageId: id }}
          alt={source.documentName ?? ''}
          className="max-h-40 max-w-full rounded-radius-md object-contain"
        />
      ) : thumbnail?.inline ? (
        <img
          src={thumbnail.inline}
          alt=""
          className="max-h-40 max-w-full rounded-radius-md object-contain"
        />
      ) : null}
      <ModalRoot>
        <ModalTrigger render={<Button variant="outline" size="sm" />}>
          <FileText aria-hidden />
          {t('sources.viewDocument')}
        </ModalTrigger>
        <ModalContent
          aria-describedby={undefined}
          className="flex h-[calc(100dvh-2rem)] flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between gap-space-sm border-b border-line p-space-sm">
            <ModalTitle className="truncate text-sm font-medium">
              {source.documentName || t('sources.unknownDocument')}
            </ModalTitle>
            <ModalClose
              aria-label={t('common.close')}
              render={<Button variant="ghost" size="icon" />}
            >
              <X aria-hidden />
            </ModalClose>
          </div>
          <div className="min-h-0 flex-1">
            <IsolatedLocaleBoundary
              locale={i18n.language}
              namespaces={['common', 'knowledge', 'preview-errors']}
            >
              <SharedDocument
                key={attempt}
                source={source}
                shared={shared}
                retry={() => retry(attempt + 1)}
              />
            </IsolatedLocaleBoundary>
          </div>
        </ModalContent>
      </ModalRoot>
    </div>
  )
}
