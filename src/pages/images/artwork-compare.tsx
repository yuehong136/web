import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Columns2,
  MoveHorizontal,
  SplitSquareHorizontal,
  X,
} from 'lucide-react'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import type { VersionSource } from '@/api/image-artworks'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { useDocumentImage } from '@/hooks/use-document-image'

export type CompareImage = { id: string; label: string; origin?: VersionSource }
export type ComparePair = [CompareImage, CompareImage]

type Dimensions = { width: number; height: number }
function Side({
  image,
  label,
  loaded,
}: {
  image: ReturnType<typeof useDocumentImage>
  label: string
  loaded: (size: Dimensions) => void
}) {
  const [broken, setBroken] = useState(false)
  const { t } = useTranslation()
  if (!image.objectUrl) return <DocumentImageFeedback image={image} />
  if (broken) return <p role="alert">{t('common.documentImage.unavailable')}</p>
  return (
    <img
      src={image.objectUrl}
      alt={label}
      draggable={false}
      className="h-full w-full object-contain"
      onError={() => setBroken(true)}
      onLoad={(event) =>
        loaded({
          width: event.currentTarget.naturalWidth,
          height: event.currentTarget.naturalHeight,
        })
      }
    />
  )
}

export function ArtworkCompare({
  pair,
  close,
  start,
}: {
  pair: ComparePair
  close: () => void
  start?: (image: CompareImage) => void
}) {
  const { t } = useTranslation()
  const [a, b] = pair
  const left = useDocumentImage({ kind: 'runtime', fileId: a.id })
  const right = useDocumentImage({ kind: 'runtime', fileId: b.id })
  const [first, setFirst] = useState<Dimensions>()
  const [second, setSecond] = useState<Dimensions>()
  const [sideBySide, setSideBySide] = useState(false)
  const [position, setPosition] = useState(50)
  const match =
    first &&
    second &&
    first.width === second.width &&
    first.height === second.height
  const reveal = !!match && !sideBySide
  return (
    <ModalRoot
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <ModalContent className="flex max-w-6xl flex-col gap-space-md p-space-md max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none">
        <header className="flex items-center justify-between gap-space-sm">
          <ModalTitle className="text-base font-semibold">
            {t('studio.images.versions')}
          </ModalTitle>
          {match && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="ml-auto"
              onClick={() => setSideBySide(!sideBySide)}
            >
              {reveal ? <Columns2 /> : <SplitSquareHorizontal />}
              {t(reveal ? 'studio.images.sideBySide' : 'studio.images.wipe')}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.close')}
            onClick={close}
          >
            <X />
          </Button>
        </header>
        <ModalDescription className="sr-only">
          {t('studio.images.compareHint')}
        </ModalDescription>
        <div className="grid grid-cols-2 gap-space-md text-xs text-fg-muted">
          {[first, second].map((size, i) => (
            <div
              key={pair[i].id}
              className="flex min-w-0 flex-wrap items-center gap-space-xs"
            >
              <span className="truncate font-medium text-fg">
                {pair[i].label}
              </span>
              {size && (
                <span>
                  {size.width} × {size.height}
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center rounded-radius-lg bg-sunken">
          <div
            className={reveal ? 'drawing-wipe' : 'drawing-side-by-side'}
            style={
              reveal
                ? {
                    aspectRatio: first.width / first.height,
                    maxWidth: (first.width / first.height) * 60 + 'dvh',
                  }
                : undefined
            }
          >
            <div className="grid min-h-0 min-w-0 place-items-center overflow-hidden">
              <Side image={left} label={a.label} loaded={setFirst} />
            </div>
            <div
              className="grid min-h-0 min-w-0 place-items-center overflow-hidden bg-sunken"
              style={
                reveal
                  ? { clipPath: 'inset(0 0 0 ' + position + '%)' }
                  : undefined
              }
            >
              <Side image={right} label={b.label} loaded={setSecond} />
            </div>
            {reveal && (
              <>
                {/* eslint-disable-next-line no-restricted-syntax -- The native range covers the full image. Input wraps controls in a positioned text-field shell. */}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={position}
                  aria-label={t('studio.images.reveal')}
                  onChange={(event) =>
                    setPosition(event.currentTarget.valueAsNumber)
                  }
                />
                <div
                  className="drawing-divider"
                  style={{ left: position + '%' }}
                  aria-hidden
                >
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface text-fg"
                    style={{ boxShadow: 'var(--elevation-medium)' }}
                  >
                    <MoveHorizontal className="size-icon-sm" />
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          {start && (
            <Button
              type="button"
              variant="outline"
              disabled={!first}
              onClick={() => start(a)}
            >
              {t('studio.images.chooseFirst')}
            </Button>
          )}
          {reveal && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPosition(50)}
            >
              {t('studio.images.center')}
            </Button>
          )}
          {start && (
            <Button type="button" disabled={!second} onClick={() => start(b)}>
              {t('studio.images.chooseSecond')}
            </Button>
          )}
        </div>
      </ModalContent>
    </ModalRoot>
  )
}
