import { useTranslation } from 'react-i18next'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import { cn } from '@/lib/utils'
import './home-activity-mark.css'

/** What Home is doing while another page is open, in words. */
export function useHomeActivityLabel(): string | undefined {
  const { t } = useTranslation()
  const activity = useHomeActivity((state) => state.activity)
  return activity ? t(`layout.homeActivity.${activity}`) : undefined
}

/**
 * The mark on the Home entry: it breathes while an answer is being written
 * and rests once there is one to look at. Its meaning is also given in words
 * by `useHomeActivityLabel`.
 */
export function HomeActivityMark({ className }: { className?: string }) {
  const activity = useHomeActivity((state) => state.activity)
  return activity ? (
    <span
      // Each state arrives with its own motion.
      key={activity}
      aria-hidden="true"
      data-home-activity={activity}
      className={cn('home-activity-mark', className)}
    />
  ) : null
}
