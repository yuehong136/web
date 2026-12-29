import { useParams } from 'react-router'
import {
  draftTitle,
  isDraftDirty,
  pendingSaves,
  savedGraph,
  trackDraft,
  type HydratedGraph,
} from '../draft'
import { useFetchAgent } from './use-fetch-data'
import useGraphStore from '../store'
import { useSaveGraph } from './use-save-graph'

/**
 * Saves the open canvas when the server has an older one. Resolves to false
 * only when that did not work, so whatever needs the current graph on the
 * server (leaving, a retry, a debug run) can stop there.
 */
export const useSaveDraft = (saved: HydratedGraph = savedGraph) => {
  const { id } = useParams<{ id: string }>()
  const { saveGraph } = useSaveGraph(id, false) // 不显示toast
  const { data: flowDetail } = useFetchAgent()

  return async (autosave = false) => {
    // The save under way may already hold everything.
    await pendingSaves()
    const baseline = saved.current
    if (!id || baseline?.id !== id) return true
    if (autosave && !useGraphStore.getState().nodes.length) return false
    if (!isDraftDirty(baseline)) {
      // A failed save that had nothing new to send leaves nothing to repeat.
      trackDraft(baseline)
      return true
    }
    if (flowDetail?.id !== id || !flowDetail.title) return false

    const savedTitle =
      typeof flowDetail.title === 'object'
        ? flowDetail.title.zh || flowDetail.title.en || 'Untitled'
        : flowDetail.title
    const title = draftTitle() || savedTitle
    return !!(await saveGraph(title, { autosave }))
  }
}
