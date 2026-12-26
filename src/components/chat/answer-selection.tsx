import { lazy, Suspense, useEffect, useState } from 'react'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { whenIdle } from '@/lib/idle'
import type { SelectionToolbarProps } from './selection-toolbar'

const Toolbar = lazy(async () => ({
  default: (await import('./selection-toolbar')).SelectionToolbar,
}))

/**
 * The toolbar for text selected in an answer, for the end of a thread's
 * positioned element. It is fetched while the page is idle, so it is there
 * before anyone has read far enough to select something; without it the
 * browser's own menu still copies.
 */
export function AnswerSelection(props: SelectionToolbarProps) {
  const [wanted, setWanted] = useState(false)
  useEffect(() => whenIdle(() => setWanted(true), 2000), [])
  if (!wanted) return null
  return (
    <ErrorBoundary fallback={() => null}>
      <Suspense fallback={null}>
        <Toolbar {...props} />
      </Suspense>
    </ErrorBoundary>
  )
}
