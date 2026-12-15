import { AgentGlobals } from './agent-globals'

export const TavilyTopic = {
  News: 'news',
  General: 'general',
} as const

// The image model's own parameters (size, quality, ...) are sent as given.
export const initialImageGenerationValues = {
  llm_id: '',
  params: {} as Record<string, unknown>,
  prompt: AgentGlobals.SysQuery,
}
