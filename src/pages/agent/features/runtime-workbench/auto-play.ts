import { prepareAutoRead } from '@/lib/auto-read'
import { AgentRuntimeStatus, type RuntimeMessage } from './types'

type FlowNodes = readonly { data?: unknown }[] | undefined

const playsByItself = ({ data }: { data?: unknown }) =>
  (data as { form?: { auto_play?: unknown } } | undefined)?.form?.auto_play ===
  true

/**
 * Reads the answer of a run aloud by itself where a Message of the flow is set
 * to. Call it in the gesture that starts the run. The nodes only tell whether
 * to ask the browser; which answer is read, the finished run says.
 */
export function prepareRunSpeech(nodes: FlowNodes) {
  const voice = nodes?.some(playsByItself) ? prepareAutoRead() : undefined
  return (status: AgentRuntimeStatus, answer?: RuntimeMessage) => {
    const finished =
      status === AgentRuntimeStatus.SUCCESS ||
      status === AgentRuntimeStatus.WAITING_INPUT
    if (finished && answer?.autoPlay) void voice?.read(answer.id)
  }
}
