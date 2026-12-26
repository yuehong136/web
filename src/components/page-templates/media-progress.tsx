import type { SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock, LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useElapsed } from '@/hooks/use-elapsed'
import './media-progress.css'

/**
 * The ground of a picture or film still being made: what it starts from, out
 * of focus, or a plain gradient, under a slow sheen. Fills its positioned
 * parent and says nothing: `MediaProgress` names the state.
 */
export function MediaForming({
  url,
  onLoad,
}: {
  url?: string | null
  onLoad?: (event: SyntheticEvent<HTMLImageElement>) => void
}) {
  return (
    <div className="media-forming" aria-hidden>
      {url && <img src={url} alt="" draggable={false} onLoad={onLoad} />}
    </div>
  )
}

/** The state and the time waited so far. There is no real progress to show. */
export function MediaProgress({
  label,
  since,
  queued,
}: {
  label: string
  /** Epoch milliseconds. */
  since: number
  queued: boolean
}) {
  const { t } = useTranslation()
  const elapsed = useElapsed(since)
  const Icon = queued ? Clock : LoaderCircle
  return (
    <div className="media-progress">
      <Icon
        className={cn(
          'size-icon-sm shrink-0',
          !queued && 'motion-safe:animate-spin',
        )}
        aria-hidden
      />
      <output>{label}</output>
      <span
        role="timer"
        className="tabular-nums"
        aria-label={t('studio.images.elapsed', { time: elapsed })}
      >
        {elapsed}
      </span>
    </div>
  )
}
