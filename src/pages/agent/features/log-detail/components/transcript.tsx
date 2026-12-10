import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  RuntimeChatMessageList,
  useRuntimeRowsOf,
} from '@/pages/agent/components/runtime-chat'
import { AgentRuntimeStatus } from '@/pages/agent/features/runtime-workbench/types'
import { mapSessionMessageToRuntimeMessage } from '@/pages/agent/explore/utils'
import { splitRuntimeMessages } from '../../runtime-workbench/wait-messages'
import type { AgentSessionMessage } from '@/types/agent'

interface TranscriptProps {
  messages: AgentSessionMessage[]
}

export function Transcript({ messages }: TranscriptProps) {
  const { t } = useTranslation()
  const rows = useRuntimeRowsOf(
    useMemo(
      () =>
        splitRuntimeMessages(
          messages.map((message, index) => ({
            ...mapSessionMessageToRuntimeMessage(message, index),
            awaitingInputs: undefined,
          })),
        ),
      [messages],
    ),
  )

  if (!messages.length) {
    return (
      <p className="text-sm text-fg-muted">
        {t('agent.runtimePanel.logDetail.noTranscript')}
      </p>
    )
  }

  return (
    <RuntimeChatMessageList
      canvasId=""
      rows={rows}
      status={AgentRuntimeStatus.IDLE}
      density="compact"
      onSubmitAwaitingInputs={() => undefined}
    />
  )
}
