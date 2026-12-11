import { useNavigation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSpinDelay } from '@/hooks/use-spin-delay'
import './route-pending.css'

/**
 * A thin bar along the top. A quick wait shows nothing and a slow one gets
 * the bar; once shown it stays long enough not to flicker. The delay and
 * minimum follow Epic Stack's progress bar (`useNavigation` + spin-delay),
 * tightened for navigations that mostly end within 300 ms.
 */
function ProgressBar({ busy }: { busy: boolean }) {
  const { t } = useTranslation()
  const visible = useSpinDelay(busy, { delay: 180, minDuration: 320 })
  if (!visible) return null
  return (
    <div
      data-navigation-progress
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden"
    >
      {/* Assistive technology gets a native, indeterminate progress element. */}
      <progress className="sr-only" aria-label={t('common.loading')} />
      <div
        aria-hidden="true"
        className="route-progress-bar h-full w-full origin-left bg-accent-solid"
      />
    </div>
  )
}

/**
 * The bar while a navigation is pending. The page on screen stays until the
 * next one is ready.
 */
export function NavigationProgress() {
  return <ProgressBar busy={useNavigation().state !== 'idle'} />
}

/**
 * Stands in for the page on a first visit: the workbench frame is on screen
 * and the page's code is still arriving. The same bar as between pages, not a
 * page-sized loading state.
 */
export function PagePending() {
  return <ProgressBar busy />
}
