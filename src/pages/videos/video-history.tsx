import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Clapperboard, RefreshCw } from 'lucide-react'
import type { VideoJob } from '@/api/videos'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useRemoveVideo, type useVideoHistory } from '@/hooks/use-video-request'
import { VideoTile } from './video-tile'

export function VideoHistory({
  history,
  reuse,
}: {
  history: ReturnType<typeof useVideoHistory>
  /** Fills the form with a film's settings. Absent while the form is busy. */
  reuse?: (job: VideoJob) => void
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
      <div className="video-grid">
        {rows.map((job) => (
          <VideoTile
            key={job.id}
            job={job}
            onReuse={reuse && (() => reuse(job))}
            onRemove={() => {
              remove.reset()
              setTarget(job)
            }}
          />
        ))}
      </div>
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
