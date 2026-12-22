import type { MCPChatServiceRequest } from '@/api/mcp-chat-service'
import type { Choice } from '@/components/skill-use/model'
import { useHomeChatOptions } from '../hooks/use-home-chat-options'
import type { HomeTurnFile } from './home-context'
import type { ChatMessage } from '../types'

export { streamMCPAgentChat } from './mcp-agent-stream'

export function homeRequest(
  input: {
    selectedModelId: string
    selectedMCPIds: readonly string[]
    history: ChatMessage[]
    userMessage: ChatMessage
    files: readonly HomeTurnFile[]
    choices?: Choice[]
  },
  settings = useHomeChatOptions.getState(),
): MCPChatServiceRequest {
  const {
    selectedModelId,
    selectedMCPIds,
    history,
    userMessage,
    files,
    choices,
  } = input
  const { mcpTimeout, verboseToolUse } = settings
  // A skill turn is a separate text-only disclosure. No implicit history, attachments or tools.
  const methods = choices?.map((c) => c.use)
  if (methods?.length && (files.length || selectedMCPIds.length))
    throw new Error('SKILL_TEXT_ONLY')
  return {
    prompt: '',
    messages: [
      ...(methods?.length
        ? []
        : history.map(({ role, content }) => ({ role, content }))),
      { role: 'user', content: userMessage.content },
    ],
    llm_name: selectedModelId,
    stream: true,
    gen_conf: {},
    mcp_ids: [...selectedMCPIds],
    mcp_timeout: mcpTimeout,
    verbose_tool_use: verboseToolUse,
    files: files.map((file) => file.id),
    structured_output: selectedMCPIds.length > 0,
    delta_stream: true,
    ...(methods?.length ? { methods } : {}),
  }
}
