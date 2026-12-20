import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Clapperboard,
  Download,
  LoaderCircle,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  ModalRoot,
  ModalTrigger,
  ModalContent,
  ModalTitle,
  ModalDescription,
  ModalClose,
} from '@/components/ui/modal-primitives'
import {
  canCancelVideo,
  videoResolution,
  awaitingVideo,
  type VideoJob,
} from '@/api/videos'
import {
  useCancelVideo,
  useRemoveVideo,
  useVideoContent,
  type useVideoHistory,
} from '@/hooks/use-video-request'
import { getCurrentLanguage } from '@/locales/i18n'
import { cn } from '@/lib/utils'

function Player({
  job,
  content,
}: {
  job: VideoJob
  content: ReturnType<typeof useVideoContent>
}) {
  const { t } = useTranslation()
  const { url, error, retry } = content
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
  if (!url)
    return (
      <output className="flex items-center gap-space-sm text-sm">
        <LoaderCircle className="size-icon-sm motion-safe:animate-spin" />
        {t('common.loading')}
      </output>
    )
  return (
    <>
      <video
        src={url}
        controls
        muted
        playsInline
        preload="metadata"
        aria-label={job.prompt}
        onError={() => setFailed(true)}
        onLoadedMetadata={() => setFailed(false)}
        className="media-workspace-player w-full rounded-radius-lg bg-sunken object-contain"
      />
      {failed && (
        <p role="alert" className="text-sm text-warning-fg">
          {t('studio.videos.decode')}
        </p>
      )}
      <Button type="button" asChild>
        <a href={url} download={'video-' + job.id + '.mp4'}>
          <Download />
          {t('studio.videos.download')}
        </a>
      </Button>
    </>
  )
}

function WatchVideo({ job }: { job: VideoJob }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const content = useVideoContent(job, open)
  return (
    <ModalRoot open={open} onOpenChange={setOpen}>
      <ModalTrigger
        render={<Button type="button" size="sm" variant="outline" />}
      >
        <Play />
        {t('studio.videos.open')}
      </ModalTrigger>
      <ModalContent className="space-y-space-base p-space-lg">
        <div className="flex items-center justify-between gap-space-sm">
          <ModalTitle className="truncate font-semibold">
            {job.model}
          </ModalTitle>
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
        <ModalDescription className="line-clamp-3 text-sm wrap-anywhere text-fg-muted">
          {job.prompt}
        </ModalDescription>
        {open && <Player job={job} content={content} />}
      </ModalContent>
    </ModalRoot>
  )
}

function Job({ job, onRemove }: { job: VideoJob; onRemove: () => void }) {
  const { t } = useTranslation()
  const cancel = useCancelVideo()
  const pending = awaitingVideo(job)
  const warning = ['unknown', 'copy_failed', 'failed', 'expired'].includes(
    job.status,
  )
  const unconfirmed =
    canCancelVideo(job) &&
    (cancel.isError || (cancel.isSuccess && cancel.data.status !== 'cancelled'))
  return (
    <article className="space-y-space-sm border-b border-line-subtle pb-space-lg">
      <div className="flex flex-wrap items-center gap-x-space-sm gap-y-space-xs text-xs text-fg-muted">
        <span className="truncate font-medium text-fg">{job.model}</span>
        <time dateTime={new Date(job.created_at * 1000).toISOString()}>
          {new Date(job.created_at * 1000).toLocaleString(
            getCurrentLanguage(),
            { dateStyle: 'medium', timeStyle: 'short' },
          )}
        </time>
        <span>
          {t('studio.videos.seconds', { value: job.seconds })} ·{' '}
          {job.provider === 'Kling' && job.frame_id
            ? videoResolution(job.size)
            : job.size}
        </span>
      </div>
      <p className="max-h-24 overflow-auto text-sm wrap-anywhere whitespace-pre-wrap">
        {job.prompt}
      </p>
      <div className="flex flex-wrap items-center gap-space-sm">
        <span
          className={cn(
            'inline-flex items-center gap-space-xs text-sm',
            warning ? 'text-warning-fg' : 'text-fg-muted',
          )}
        >
          {pending && (
            <LoaderCircle className="size-icon-sm shrink-0 motion-safe:animate-spin" />
          )}
          {t(
            job.error_code === 'provider_quota'
              ? 'studio.images.provider_quota'
              : job.error_code === 'invalid_video_frame'
                ? 'studio.videos.invalid'
                : 'studio.videos.' + job.status,
          )}
        </span>
        {job.status === 'succeeded' && <WatchVideo job={job} />}
        {canCancelVideo(job) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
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
      {unconfirmed && (
        <p role="alert" className="text-sm text-warning-fg">
          {t('studio.videos.cancelHint')}
        </p>
      )}
      {!unconfirmed && pending && job.error_code === 'video_poll_failed' && (
        <p className="text-sm text-warning-fg">
          {t('studio.videos.pollError')}
        </p>
      )}
    </article>
  )
}

export function VideoHistory({
  history,
}: {
  history: ReturnType<typeof useVideoHistory>
}) {
  const { t } = useTranslation()
  const remove = useRemoveVideo()
  const [target, setTarget] = useState<VideoJob | null>(null)
  const [heading, setHeading] = useState<HTMLHeadingElement | null>(null)
  const rows = history.data?.pages.flatMap((page) => page.items) ?? []
  return (
    <section
      aria-labelledby="video-history"
      className="min-w-0 space-y-space-lg p-space-lg"
    >
      <div className="flex items-center justify-between gap-space-sm">
        <h2
          ref={setHeading}
          tabIndex={-1}
          id="video-history"
          className="font-semibold"
        >
          {t('studio.videos.history')}
        </h2>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={history.isFetching}
          onClick={() => void history.refetch()}
        >
          <RefreshCw />
          {t('studio.videos.refresh')}
        </Button>
      </div>
      {history.isPending && (
        <output className="text-sm text-fg-muted">{t('common.loading')}</output>
      )}
      {history.isError && (
        <p role="alert" className="text-sm text-danger-fg">
          {t('studio.videos.historyError')}
        </p>
      )}
      {history.isSuccess && !rows.length && (
        <div className="flex min-h-72 flex-col items-center justify-center gap-space-sm rounded-radius-xl border border-dashed border-line px-space-base text-center">
          <Clapperboard
            className="mb-space-xs size-10 text-fg-subtle"
            aria-hidden
          />
          <h3 className="text-base font-medium">{t('studio.videos.empty')}</h3>
          <p className="text-sm text-fg-muted">
            {t('studio.videos.emptyHint')}
          </p>
        </div>
      )}
      {rows.map((job) => (
        <Job
          key={job.id}
          job={job}
          onRemove={() => {
            remove.reset()
            setTarget(job)
          }}
        />
      ))}
      {history.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          loading={history.isFetchingNextPage}
          disabled={history.isFetching}
          onClick={() => void history.fetchNextPage()}
        >
          {t('studio.videos.more')}
        </Button>
      )}
      <ConfirmDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) setTarget(null)
        }}
        title={t('studio.videos.delete')}
        description={t('studio.videos.deleteHint')}
        pending={remove.isPending}
        variant="destructive"
        confirmLabel={t('common.delete')}
        returnFocus={heading}
        onConfirm={() => {
          if (target)
            remove.mutate(target.id, { onSuccess: () => setTarget(null) })
        }}
      >
        <p className="line-clamp-2 wrap-anywhere">{target?.prompt}</p>
        {remove.isError && (
          <p className="text-sm text-danger-fg" role="alert">
            {t('studio.images.deleteError')}
          </p>
        )}
      </ConfirmDialog>
    </section>
  )
}
