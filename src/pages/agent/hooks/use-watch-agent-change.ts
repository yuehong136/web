import { useEffect, useEffectEvent } from 'react'
import { useParams } from 'react-router-dom'
import useGraphStore from '../store'
import { trackDraft, useAgentDraft, type HydratedGraph } from '../draft'
import { useSaveDraft } from './use-save-draft'

/** 最后一次改动之后多久自动保存 */
const AUTOSAVE_DELAY_MS = 20_000

/**
 * Watches the draft and saves it 20 s after the last change. Returns the same
 * save for a leave or a retry: it resolves to false only when the draft could
 * not be saved.
 */
export const useWatchAgentChange = (hydrated: HydratedGraph) => {
  const { id } = useParams<{ id: string }>()
  const save = useSaveDraft(hydrated)

  // Reading the saved canvas back gives a new `save`, not a new 20 s.
  const autosave = useEffectEvent(() => void save())

  // 监听节点、边和名称的变化，防抖保存。订阅 store 而不是渲染：否则拖动节点的
  // 每一帧都会重新渲染整个编辑页。
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onEdit = () => {
      trackDraft(hydrated.current)
      clearTimeout(timer)
      timer = setTimeout(() => autosave(), AUTOSAVE_DELAY_MS)
    }
    const stopGraph = useGraphStore.subscribe((state, previous) => {
      if (state.nodes !== previous.nodes || state.edges !== previous.edges)
        onEdit()
    })
    const stopTitle = useAgentDraft.subscribe((state, previous) => {
      if (state.title !== previous.title) onEdit()
    })
    // A save that failed for want of a connection goes out when it is back.
    const onOnline = () => {
      if (useAgentDraft.getState().phase === 'failed') autosave()
    }
    window.addEventListener('online', onOnline)

    return () => {
      stopGraph()
      stopTitle()
      clearTimeout(timer)
      window.removeEventListener('online', onOnline)
    }
  }, [hydrated, id])

  return save
}
