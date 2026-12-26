import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, LoaderCircle, SlidersHorizontal, X } from 'lucide-react'
import type { VideoJob } from '@/api/videos'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
  ModalClose,
} from '@/components/ui/modal-primitives'
import { useVideoContent } from '@/hooks/use-video-request'
import { useReducedMotionPreference } from '@/themes/use-reduced-motion'

interface Film {
  job: VideoJob
  ratio: number
  /** The first frame, shown until the film can play. */
  poster: string | null
}

/** Mounted while the film is open; its file is released on closing. */
function Screen({ job, ratio, poster }: Film) {
  const { t } = useTranslation()
  const still = useReducedMotionPreference()
  const { url, error, retry } = useVideoContent(job, true)
  const [actual, setActual] = useState<number>()
  const [failed, setFailed] = useState(false)
  if (error)
    return (
      <div className="space-y-space-sm text-sm" role="alert">
        <p>{t('studio.videos.unavailable')}</p>
        <Button type="button" variant="outline" onClick={() => void retry()}>
          {t('common.retry')}
        </Button>
      </div>
    )
  const style = { '--ratio': actual ?? ratio } as CSSProperties
  if (!url)
    return (
      <div className="video-screen" style={style}>
        {poster && <img src={poster} alt="" />}
        <output className="media-progress">
          <LoaderCircle className="size-icon-sm motion-safe:animate-spin" />
          {t('common.loading')}
        </output>
      </div>
    )
  return (
    <>
      <video
        src={url}
        poster={poster ?? undefined}
        controls
        muted
        loop
        autoPlay={!still}
        playsInline
        aria-label={job.prompt}
        onError={() => setFailed(true)}
        onLoadedMetadata={({ currentTarget: film }) => {
          setFailed(false)
          if (film.videoWidth && film.videoHeight)
            setActual(film.videoWidth / film.videoHeight)
        }}
        className="video-screen"
        style={style}
      />
      {failed && (
        <p role="alert" className="text-sm text-warning-fg">
          {t('studio.videos.decode')}
        </p>
      )}
      <Button type="button" asChild className="order-last self-start">
        <a href={url} download={'video-' + job.id + '.mp4'}>
          <Download />
          {t('studio.videos.download')}
        </a>
      </Button>
    </>
  )
}

export function VideoViewer({
  onReuse,
  children,
  ...film
}: Film & {
  onReuse?: () => void
  /** The trigger. */
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { job } = film
  // The form takes the focus then, not the film that was opened.
  const reusing = useRef(false)
  return (
    <ModalRoot
      onOpenChange={(open) => {
        if (open) reusing.current = false
      }}
    >
      {children}
      <ModalContent
        className="video-viewer"
        finalFocus={() => !reusing.current}
      >
        <div className="flex items-center gap-space-sm">
          <ModalTitle className="mr-auto truncate font-semibold">
            {job.model}
          </ModalTitle>
          <ModalClose
            render={<Button type="button" size="sm" variant="ghost" />}
            disabled={!onReuse}
            onClick={() => {
              reusing.current = true
              onReuse?.()
            }}
          >
            <SlidersHorizontal />
            {t('studio.images.reuse')}
          </ModalClose>
          <ModalClose
            render={
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={t('common.close')}
              />
            }
          >
            <X />
          </ModalClose>
        </div>
        <Screen {...film} />
        <ModalDescription className="max-h-24 overflow-y-auto text-sm wrap-anywhere whitespace-pre-wrap text-fg-muted">
          {job.prompt}
        </ModalDescription>
      </ModalContent>
    </ModalRoot>
  )
}
