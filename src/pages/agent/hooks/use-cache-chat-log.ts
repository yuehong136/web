import get from 'lodash/get.js'
import isEmpty from 'lodash/isEmpty.js'
import { useCallback, useMemo, useState } from 'react'
import type { INodeEvent, INodeData } from './use-node-loading'

export interface IEventItem {
  event: string
  message_id: string
  task_id?: string
  data?: INodeData
}

export type IEventList = IEventItem[]

export const MessageEventType = {
  Message: 'message',
  MessageEnd: 'message_end',
  NodeStarted: 'node_started',
  NodeFinished: 'node_finished',
} as const

export const ExcludeTypes = [
  MessageEventType.Message,
  MessageEventType.MessageEnd,
]

const NO_EVENTS: IEventList = []

export function useCacheChatLog(scope?: string) {
  const [messageIdPool, setMessageIdPool] = useState<
    Record<string, IEventList>
  >({})

  const [latestTaskId, setLatestTaskId] = useState('')

  const [currentMessageId, setCurrentMessageId] = useState('')

  const [previousScope, setPreviousScope] = useState(scope)
  if (previousScope !== scope) {
    setPreviousScope(scope)
    setMessageIdPool({})
    setLatestTaskId('')
    setCurrentMessageId('')
  }

  const clearEventList = useCallback(() => {
    setMessageIdPool({})
    setLatestTaskId('')
    setCurrentMessageId('')
  }, [])

  const addEventList = useCallback((events: IEventList, message_id: string) => {
    if (!isEmpty(events)) {
      const taskId = get(events, '0.task_id')
      if (taskId) setLatestTaskId(taskId)

      // Every reader leaves streamed text out, so it is not kept: a chunk
      // must not render the canvas this pool belongs to.
      const kept = events.filter((event) =>
        ExcludeTypes.every((type) => type !== event.event),
      )
      if (!kept.length) return

      setMessageIdPool((prev) => {
        const list = [...(prev[message_id] ?? [])]

        kept.forEach((event) => {
          if (!list.some((y) => y === event)) {
            list.push(event)
          }
        })

        return { ...prev, [message_id]: list }
      })
    }
  }, [])

  const currentEventListWithoutMessage = useMemo(() => {
    const list = messageIdPool[currentMessageId]?.filter(
      (x) =>
        x.message_id === currentMessageId &&
        ExcludeTypes.every((y) => y !== x.event),
    )
    return list as INodeEvent[]
  }, [currentMessageId, messageIdPool])

  const currentEventListWithoutMessageById = useCallback(
    (messageId: string) => {
      const list = messageIdPool[messageId]?.filter(
        (x) =>
          x.message_id === messageId &&
          ExcludeTypes.every((y) => y !== x.event),
      )
      // A run that has only streamed text so far has no entry yet.
      return (list ?? NO_EVENTS) as INodeEvent[]
    },
    [messageIdPool],
  )

  return {
    currentEventListWithoutMessage,
    currentEventListWithoutMessageById,
    clearEventList,
    addEventList,
    setCurrentMessageId,
    currentMessageId,
    latestTaskId,
    setLatestTaskId,
  }
}
