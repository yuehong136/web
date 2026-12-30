import type { AgentDsl } from '@/types/agent'
import { updateAgent } from './agent-save'

/** Puts a stored canvas in the place of the current one. Everything that is
 * not sent, the name among it, stays as it is. */
export const replaceAgentDsl = (agentId: string, dsl: AgentDsl) =>
  updateAgent(agentId, { dsl })
