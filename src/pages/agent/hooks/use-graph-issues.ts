import isEqual from 'lodash/isEqual.js'
import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'
import type { AgentDsl } from '@/types/agent'
import useGraphStore from '../store'
import { checkGraph, type GraphIssue } from '../validation/graph-checks'

/** After the last change: a problem that is being fixed is not worth a word. */
const QUIET_MS = 600

/**
 * What the checks find on the open canvas, kept up to date while it is edited;
 * undefined until the first check. `revision` is what else the checks read: the
 * conversation variables.
 */
export function useGraphIssues(
  ready: boolean,
  buildDslData: () => AgentDsl,
  revision?: unknown,
) {
  const [issues, setIssues] = useState<GraphIssue[]>()
  const check = useEffectEvent(() => {
    let found: GraphIssue[] = []
    try {
      found = checkGraph(buildDslData())
    } catch (error) {
      // Hints: a graph they cannot make sense of can still be opened and mended.
      console.error('The canvas could not be checked:', error)
    }
    setIssues((known) => (isEqual(known, found) ? known : found))
  })

  // Before the first paint: whether there is something to say decides how much
  // room the canvas gets.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The graph store is filled by the layout effect before this one, so there is nothing to read while rendering.
    if (ready) check()
  }, [ready, revision])

  useEffect(() => {
    if (!ready) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = useGraphStore.subscribe((state, previous) => {
      if (state.nodes === previous.nodes && state.edges === previous.edges)
        return
      clearTimeout(timer)
      timer = setTimeout(() => check(), QUIET_MS)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [ready])

  return issues
}
