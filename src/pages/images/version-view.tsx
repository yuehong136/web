import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  Brush,
  Download,
  ImagePlus,
  Layers,
  Pencil,
  Plus,
} from 'lucide-react'
import type { ArtworkVersion, VersionInfo } from '@/api/image-artworks'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useImageBatch } from '@/hooks/use-image-generation-request'
import { Attribution } from '@/pages/images/artwork'
import { ns } from '@/pages/images/work-feedback'
import { formatDate } from '@/lib/utils'

export type Handoff = 'base' | 'mask' | 'reference' | 'split' | 'root'

function FileImage({
  file,
  direct = false,
}: {
  file: string
  direct?: boolean
}) {
  const { t } = useTranslation()
  const image = useDocumentImage({ kind: 'runtime', fileId: file })
  return image.objectUrl ? (
    <div className="work-full-image">
      <img src={image.objectUrl} alt={t(ns + 'image')} draggable={false} />
      {direct && (
        <Button asChild size="sm" variant="secondary">
          <a download={'image-' + file.slice(0, 8)} href={image.objectUrl}>
            <Download />
            {t('studio.images.download')}
          </a>
        </Button>
      )}
    </div>
  ) : (
    <DocumentImageFeedback image={image} />
  )
}

function Prompt({ batchId }: { batchId: string }) {
  const { t } = useTranslation()
  const batch = useImageBatch(batchId)
  if (batch.isPending) return <output>{t('common.loading')}</output>
  return batch.data ? (
    <div className="grid min-w-0 gap-space-sm">
      <Attribution batch={batch.data} />
      {batch.data.prompt && <p className="work-prompt">{batch.data.prompt}</p>}
    </div>
  ) : (
    <p className="text-xs text-fg-muted">{t(ns + 'batchUnavailable')}</p>
  )
}

interface ViewProps {
  version: ArtworkVersion
  info?: VersionInfo
  allowed: Handoff[]
  handoff: (action: Handoff) => void
  busy: boolean
}

export function VersionView({
  version,
  info,
  allowed,
  handoff,
  busy,
}: ViewProps) {
  const { t } = useTranslation()
  const { output } = version
  const [index, setIndex] = useState(0)
  const file =
    output.kind === 'flat'
      ? output.file_id
      : output.kind === 'files'
        ? output.file_ids[index]
        : info?.file_id || info?.thumbnail_file_id
  const icons = {
    base: Pencil,
    mask: Brush,
    reference: ImagePlus,
    split: Layers,
    root: Plus,
  }
  return (
    <>
      <section className="work-canvas">
        <div className="work-viewport">
          {file ? (
            <FileImage
              key={file}
              file={file}
              direct={output.kind === 'files'}
            />
          ) : (
            <p>{t(ns + 'noPreview')}</p>
          )}
        </div>
        {output.kind === 'files' && (
          <div className="work-file-list">
            {output.file_ids.map((id, i) => (
              <Button
                type="button"
                size="sm"
                key={id}
                variant={i === index ? 'secondary' : 'ghost'}
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
              >
                {t('studio.images.fileIndex', { index: i + 1 })}
              </Button>
            ))}
          </div>
        )}
      </section>
      <aside className="work-panel">
        <div className="work-info">
          <div>
            <h3 className="text-base font-semibold">
              {info && 'V' + info.number + ' · '}
              {t(ns + 'operation.' + version.operation)}
            </h3>
            <time
              className="text-xs text-fg-muted"
              dateTime={version.created_at}
            >
              {formatDate(version.created_at)}
            </time>
          </div>
          {output.kind === 'files' && (
            <p className="text-sm text-warning-fg">{t(ns + 'filesOnly')}</p>
          )}
          {version.batch_id ? (
            <Prompt batchId={version.batch_id} />
          ) : (
            <p className="text-sm text-fg-muted">{t(ns + 'local')}</p>
          )}
          {allowed.length > 0 && (
            <div className="work-continue">
              <h4 className="text-xs font-medium text-fg-muted">
                {t(ns + 'continue')}
              </h4>
              {allowed.map((action) => {
                const Icon = icons[action]
                return (
                  <Button
                    type="button"
                    key={action}
                    variant={action === 'base' ? 'secondary' : 'ghost'}
                    className="justify-start"
                    disabled={busy}
                    onClick={() => handoff(action)}
                  >
                    <Icon />
                    {t(ns + 'use.' + action)}
                    <ArrowRight className="ml-auto text-fg-subtle" />
                  </Button>
                )
              })}
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
