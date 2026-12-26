import {
  useCallback,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type Ref,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChevronLeft,
  ChevronRight,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { GeneratedImage } from '@/api/image-generations'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { useDocumentImage } from '@/hooks/use-document-image'
import { usePanZoom } from '@/hooks/use-pan-zoom'
import type { Size } from '@/lib/pan-zoom'
import { cn } from '@/lib/utils'
import '@/styles/pan-zoom.css'

interface Loaded {
  url: string
  size: Size
}

/**
 * One picture, holding its private file while mounted. The neighbour is
 * mounted hidden, so turning to it shows a decoded picture without a blank
 * frame, and leaving releases its file.
 */
function Photo({
  image,
  label,
  shown,
  turn,
  content,
  report,
}: {
  image: GeneratedImage
  label: string
  shown: boolean
  turn: number
  content: Ref<HTMLDivElement>
  report: (id: string, loaded?: Loaded) => void
}) {
  const { t } = useTranslation()
  const result = useDocumentImage({ kind: 'runtime', fileId: image.id })
  const url = result.objectUrl
  const [size, setSize] = useState<Size>()
  const [broken, setBroken] = useState(false)
  const { id } = image
  // Before the paint, or the picture would show in the shape of the last one.
  useLayoutEffect(() => {
    if (!url || !size || broken) return
    report(id, { url, size })
    return () => report(id)
  }, [id, url, size, broken, report])
  if (!url || broken)
    return (
      <div className="artwork-photo-notice" hidden={!shown}>
        {broken ? (
          <p role="alert">{t('common.documentImage.invalid')}</p>
        ) : (
          <DocumentImageFeedback image={result} />
        )}
      </div>
    )
  return (
    <div
      ref={shown ? content : undefined}
      hidden={!shown}
      className={cn(
        'pan-zoom-content artwork-photo',
        !!image.layer?.z_index && 'drawing-transparency',
      )}
      data-sideways={turn % 180 !== 0}
      data-ready={!!size}
    >
      <img
        src={url}
        alt={label}
        draggable={false}
        style={{ rotate: turn + 'deg' }}
        onError={() => setBroken(true)}
        onLoad={({ currentTarget }) =>
          setSize({
            width: currentTarget.naturalWidth,
            height: currentTarget.naturalHeight,
          })
        }
      />
    </div>
  )
}

export function useArtworkStage(image: GeneratedImage, batchId: string) {
  const [loaded, setLoaded] = useState<Record<string, Loaded | undefined>>({})
  const [turned, setTurned] = useState({ id: image.id, angle: 0 })
  const current = loaded[image.id]
  const turn = turned.id === image.id ? turned.angle : 0
  const sideways = turn % 180 !== 0
  const size = current?.size
  const view = usePanZoom({
    size: size && sideways ? { width: size.height, height: size.width } : size,
    subject: batchId,
    drag: true,
  })
  const report = useCallback(
    (id: string, value?: Loaded) =>
      setLoaded((old) => ({ ...old, [id]: value })),
    [],
  )
  /** Upright again by the shorter way round. */
  const straighten = () =>
    setTurned({ id: image.id, angle: Math.round(turn / 360) * 360 })
  return {
    ...view,
    current,
    turn,
    report,
    rotate: () => setTurned({ id: image.id, angle: turn + 90 }),
    fit: () => {
      straighten()
      view.fit()
    },
    onKeyDown: (event: KeyboardEvent) => {
      view.onKeyDown(event)
      if (event.key === '0' && event.nativeEvent.defaultPrevented) straighten()
    },
  }
}

export function ArtworkStage({
  image,
  label,
  ahead,
  stage,
  previous,
  next,
}: {
  image: GeneratedImage
  label: string
  /** The picture the reader will probably turn to. */
  ahead?: GeneratedImage
  stage: Pick<
    ReturnType<typeof useArtworkStage>,
    'viewport' | 'content' | 'current' | 'turn' | 'report'
  >
  previous?: () => void
  next?: () => void
}) {
  const { t } = useTranslation()
  const { viewport, content, current, turn, report } = stage
  // Only once this picture is there: it must not wait for the next one.
  const photos = current && ahead ? [image, ahead] : [image]
  const sides = [
    {
      side: 'previous',
      label: t('common.carousel.previous'),
      key: 'ArrowLeft',
      icon: ChevronLeft,
      go: previous,
    },
    {
      side: 'next',
      label: t('common.carousel.next'),
      key: 'ArrowRight',
      icon: ChevronRight,
      go: next,
    },
  ]
  return (
    <div className="artwork-stage">
      <div ref={viewport} className="pan-zoom artwork-viewport">
        {photos.map((photo) => (
          <Photo
            key={photo.id}
            image={photo}
            label={photo === image ? label : ''}
            shown={photo === image}
            turn={photo === image ? turn : 0}
            content={content}
            report={report}
          />
        ))}
      </div>
      {(previous || next) &&
        sides.map(({ side, label, key, icon: Icon, go }) => (
          <div key={side} className="artwork-side" data-side={side}>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="rounded-full"
              aria-label={label}
              aria-keyshortcuts={key}
              title={label}
              // Stays focusable at either end, or the arrow keys would stop
              // working for whoever got there with this button.
              aria-disabled={!go}
              onClick={go}
            >
              <Icon />
            </Button>
          </div>
        ))}
    </div>
  )
}

export function StageControls({
  stage,
}: {
  stage: Pick<
    ReturnType<typeof useArtworkStage>,
    | 'current'
    | 'scale'
    | 'fitted'
    | 'maxed'
    | 'zoomIn'
    | 'zoomOut'
    | 'fit'
    | 'rotate'
  >
}) {
  const { t } = useTranslation()
  const idle = !stage.current
  return (
    <div className="flex items-center gap-space-2xs">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={idle || stage.fitted}
        aria-label={t('common.documentImage.zoomOut')}
        title={t('common.documentImage.zoomOut')}
        aria-keyshortcuts="-"
        onClick={stage.zoomOut}
      >
        <ZoomOut />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-xs tabular-nums"
        disabled={idle}
        title={t('studio.images.fit')}
        aria-keyshortcuts="0"
        onClick={stage.fit}
      >
        {idle ? '–' : Math.round(stage.scale * 100) + '%'}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={idle || stage.maxed}
        aria-label={t('common.documentImage.zoomIn')}
        title={t('common.documentImage.zoomIn')}
        aria-keyshortcuts="+"
        onClick={stage.zoomIn}
      >
        <ZoomIn />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={idle}
        aria-label={t('common.documentImage.rotate')}
        title={t('common.documentImage.rotate')}
        onClick={stage.rotate}
      >
        <RotateCw />
      </Button>
    </div>
  )
}
