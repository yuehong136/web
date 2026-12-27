import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { observeArtifactIdentity } from '@/components/chat/artifact-identity'
import type { ChatSettings } from '@/components/chat/chat-settings.types'
import { isRunTerminal } from '@/lib/streaming'
import type { MyLLMProvider } from '@/stores/model'
import {
  comparisonModels,
  createComparison,
  type SharedQuestion,
} from '@/pages/explore/hooks/model-comparison'

export interface ModelComparisonOptions {
  appId: string
  settings: ChatSettings
  initialModel?: string
  providers: MyLLMProvider
  onClose: () => void
}

export function useModelComparison({
  appId,
  settings,
  providers,
  initialModel,
  onClose,
}: ModelComparisonOptions) {
  const available = useMemo(
    () => comparisonModels(providers, initialModel),
    [providers, initialModel],
  )
  const [comparison] = useState(() => createComparison(available))
  useLayoutEffect(() => {
    comparison.initialize(available)
  }, [available, comparison])
  const { columns, turns, focus } = useStore(comparison.store)
  const [removing, setRemoving] = useState<number>()
  const [selected, setSelected] = useState(0)
  const remove = (index: number) => {
    if (!comparison.remove(index)) return
    // Keep the current tab if possible; otherwise show its nearest neighbour.
    setSelected((current) =>
      current > index ? current - 1 : Math.min(current, columns.length - 2),
    )
    setRemoving(undefined)
  }
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })
  // The parent keys this workspace by app. Invalidate even a batched account switch.
  useLayoutEffect(() => {
    const controller = new AbortController()
    observeArtifactIdentity(() => {
      comparison.cancel()
      close.current()
    }, controller.signal)
    return () => {
      controller.abort()
      comparison.cancel()
    }
  }, [comparison])

  const statuses = columns.map(
    ({ branch }, index) =>
      turns.findLast((turn) => turn.answers[index]?.column.branch === branch)
        ?.answers[index]?.phase,
  )
  const running = statuses.some((phase) => phase && !isRunTerminal(phase))
  const usable = columns.map(({ model }) =>
    available.some((item) => item.reference === model.reference),
  )
  const canSend =
    !running &&
    columns.length > 0 &&
    (focus === undefined ? usable.every(Boolean) : usable[focus])
  const extra = available.find(
    (item) => !columns.some(({ model }) => model.reference === item.reference),
  )
  const send = (question: SharedQuestion) => {
    if (!canSend) return false
    return comparison.send(question, {
      chat_id: appId,
      quote: settings.quote,
      ...(settings.metadataFilterMode === 'manual' &&
      settings.metadataCondition.conditions?.length
        ? { metadata_condition: settings.metadataCondition }
        : {}),
    })
  }
  return {
    ...comparison,
    columns,
    turns,
    focus,
    statuses,
    usable,
    available,
    running,
    canSend,
    send,
    next: columns.length < 3 ? extra : undefined,
    selected,
    setSelected,
    canRemove: columns.length > 1,
    removing: removing === undefined ? undefined : columns[removing],
    cancelRemoval: () => setRemoving(undefined),
    confirmRemoval: () => {
      if (removing !== undefined) remove(removing)
    },
    requestRemoval: (index: number) => {
      if (running || columns.length < 2 || !columns[index]) return
      if (turns.some((turn) => turn.answers[index])) setRemoving(index)
      else remove(index)
    },
  }
}
export type ModelComparison = ReturnType<typeof useModelComparison>
