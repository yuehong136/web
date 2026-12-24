import { useCallback, useEffect, useState } from 'react'
import useGraphStore from '../store'
import { useSaveGraph } from './use-save-graph'
import { useParams } from 'react-router-dom'
import {
  useFetchAgent,
  hasGraphEdits,
  type HydratedGraph,
} from './use-fetch-data'
import { formatRelativeTime } from '@/lib/utils'

/** 最后一次改动之后多久自动保存 */
const AUTOSAVE_DELAY_MS = 20_000

// 格式化时间显示
const formatDate = (timestamp: number) => {
  return formatRelativeTime(timestamp)
}

// 监听画布变化并自动保存
export const useWatchAgentChange = (hydrated: HydratedGraph) => {
  const { id } = useParams<{ id: string }>()
  const [time, setTime] = useState<string>()
  const { saveGraph } = useSaveGraph(id, false, hydrated) // 不显示toast
  const { data: flowDetail } = useFetchAgent()

  // 保存后更新时间显示
  const setSaveTime = useCallback((updateTime: number) => {
    setTime(formatDate(updateTime))
  }, [])

  const updateTime = flowDetail?.update_time
  const [previousUpdateTime, setPreviousUpdateTime] = useState(updateTime)
  if (previousUpdateTime !== updateTime) {
    setPreviousUpdateTime(updateTime)
    setTime(updateTime ? formatDate(updateTime) : undefined)
  }
  const displayedTime =
    time ?? (updateTime ? formatDate(updateTime) : undefined)

  // 监听节点和边的变化，防抖保存。订阅 store 而不是渲染：否则拖动节点的
  // 每一帧都会重新渲染整个编辑页。
  useEffect(() => {
    const autosave = async () => {
      const { nodes, edges } = useGraphStore.getState()
      const baseline = hydrated.current
      if (
        !id ||
        baseline?.id !== id ||
        flowDetail?.id !== id ||
        !flowDetail.title ||
        !hasGraphEdits({ nodes, edges }, baseline)
      )
        return

      try {
        // 获取title
        const titleText =
          typeof flowDetail.title === 'object'
            ? flowDetail.title.zh || flowDetail.title.en || 'Untitled'
            : flowDetail.title || 'Untitled'

        const ret = await saveGraph(titleText)
        if (ret?.update_time) {
          setSaveTime(ret.update_time)
        }
      } catch (error) {
        console.error('[autosave] save failed:', error)
      }
    }

    let timer = setTimeout(autosave, AUTOSAVE_DELAY_MS)
    const unsubscribe = useGraphStore.subscribe((state, previous) => {
      if (state.nodes === previous.nodes && state.edges === previous.edges)
        return
      clearTimeout(timer)
      timer = setTimeout(autosave, AUTOSAVE_DELAY_MS)
    })

    return () => {
      unsubscribe()
      clearTimeout(timer)
    }
  }, [id, flowDetail, saveGraph, setSaveTime, hydrated])

  return displayedTime
}
