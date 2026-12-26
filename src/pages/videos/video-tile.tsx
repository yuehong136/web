import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlert, Play, SlidersHorizontal, Trash2 } from 'lucide-react'
import {
  awaitingVideo,
  canCancelVideo,
  videoResolution,
  type VideoJob,
} from '@/api/videos'
import { MediaProgress } from '@/components/page-templates/media-progress'
import { Button } from '@/components/ui/button'
import { ModalTrigger } from '@/components/ui/modal-primitives'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useCancelVideo } from '@/hooks/use-video-request'
import { getCurrentLanguage } from '@/locales/i18n'
import { useNearArtwork } from '@/pages/images/use-near-artwork'
import { cn } from '@/lib/utils'
import { videoRatio } from './video-ratio'
import { VideoViewer } from './video-viewer'
import './video-tile.css'

/** From here on a film is upright enough to take the height of two rows. */
const UPRIGHT = 0.85

function statusKey({ status, error_code }: VideoJob) {
  if (error_code === 'provider_quota') return 'studio.images.provider_quota'
  if (error_code === 'invalid_video_frame') return 'studio.videos.invalid'
  return 'studio.videos.' + status
}

export function VideoTile({
  job,
  onReuse,
  onRemove,
}: {
  job: VideoJob
  /** Absent while the form cannot be filled. */
  onReuse?: () => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const { root, visible } = useNearArtwork<HTMLElement>()
  const cancel = useCancelVideo()
  const [natural, setNatural] = useState<number>()
  const [broken, setBroken] = useState(false)
  const image = useDocumentImage(
    job.frame_id && visible ? { kind: 'runtime', fileId: job.frame_id } : null,
  )
  // The picture may have been deleted since: the prompt stands in for it.
  const framed = !!job.frame_id && !broken && !image.error
  const frame = framed ? image.objectUrl : null
  const ratio = videoRatio(job, framed ? natural : undefined)
  const pending = awaitingVideo(job)
  const [watched] = useState(pending)
  const playable = job.status === 'succeeded'
  // Too long for the badge, and it asks for something: not to submit again.
  const stuck = job.status === 'copy_failed'
  const unconfirmed =
    canCancelVideo(job) &&
    (cancel.isError || (cancel.isSuccess && cancel.data.status !== 'cancelled'))
  const created = new Date(job.created_at * 1000)
  const date = (options: Intl.DateTimeFormatOptions) =>
    created.toLocaleString(getCurrentLanguage(), options)
  const cover = (
    <>
      {framed ? (
        frame && (
          <img
            src={frame}
            alt=""
            draggable={false}
            data-forming={pending}
            data-focusing={watched && !pending}
            onError={() => setBroken(true)}
            onLoad={({ currentTarget }) =>
              setNatural(
                currentTarget.naturalWidth / currentTarget.naturalHeight,
              )
            }
          />
        )
      ) : (
        <p className="video-card">{job.prompt}</p>
      )}
      {pending && <span className="media-sheen" />}
      {playable && (
        <span className="video-play">
          <Play className="size-icon-md" />
        </span>
      )}
      <span className="video-length tabular-nums">
        {t('studio.videos.seconds', { value: job.seconds })}
      </span>
    </>
  )
  return (
    <article
      ref={root}
      className="video-tile"
      style={{ '--ratio': ratio } as CSSProperties}
      data-upright={ratio < UPRIGHT}
    >
      {playable ? (
        <VideoViewer job={job} ratio={ratio} poster={frame} onReuse={onReuse}>
          <ModalTrigger
            className="video-cover focus-ring"
            aria-label={[
              t('studio.videos.open'),
              job.prompt.slice(0, 80),
              t('studio.videos.seconds', { value: job.seconds }),
            ].join(' · ')}
          >
            {cover}
          </ModalTrigger>
        </VideoViewer>
      ) : (
        <div className="video-cover">
          {cover}
          {pending && !stuck && (
            <div className="video-progress">
              <MediaProgress
                label={t(statusKey(job))}
                since={created.getTime()}
                queued={job.status === 'queued'}
              />
            </div>
          )}
        </div>
      )}
      {framed && (
        <p
          className="line-clamp-2 text-sm font-medium wrap-anywhere"
          title={job.prompt}
        >
          {job.prompt}
        </p>
      )}
      <div className="flex min-w-0 items-center gap-space-sm text-xs text-fg-muted">
        <span className="truncate" title={job.model}>
          {job.model}
        </span>
        <span className="shrink-0">{videoResolution(job.size)}</span>
        <time
          className="ml-auto shrink-0"
          dateTime={created.toISOString()}
          title={date({ dateStyle: 'medium', timeStyle: 'short' })}
        >
          {date({
            month: 'numeric',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </time>
      </div>
      {((!pending && !playable) || stuck) && (
        <p
          className={cn(
            'flex gap-space-xs text-xs',
            job.status === 'cancelled' ? 'text-fg-muted' : 'text-warning-fg',
          )}
        >
          {job.status !== 'cancelled' && (
            <CircleAlert className="size-icon-sm shrink-0" aria-hidden />
          )}
          {t(statusKey(job))}
        </p>
      )}
      {unconfirmed && (
        <p role="alert" className="text-xs text-warning-fg">
          {t('studio.videos.cancelHint')}
        </p>
      )}
      {!unconfirmed && pending && job.error_code === 'video_poll_failed' && (
        <p className="text-xs text-warning-fg">
          {t('studio.videos.pollError')}
        </p>
      )}
      <div className="video-actions">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!onReuse}
          onClick={onReuse}
        >
          <SlidersHorizontal />
          {t('studio.images.reuse')}
        </Button>
        {canCancelVideo(job) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            loading={cancel.isPending}
            onClick={() => cancel.mutate(job.id)}
          >
            {t('studio.videos.cancel')}
          </Button>
        )}
        {!pending && (
          <Button
            className="ml-auto"
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('common.delete')}
            title={t('common.delete')}
            onClick={onRemove}
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </article>
  )
}
