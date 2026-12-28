import { AgentGlobals } from './agent-globals'

export const TavilySearchDepth = {
  Basic: 'basic',
  Advanced: 'advanced',
} as const

export const TavilyExtractDepth = {
  Basic: 'basic',
  Advanced: 'advanced',
} as const

export const TavilyExtractFormat = {
  Text: 'text',
  Markdown: 'markdown',
} as const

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

export const initialPubMedValues = {
  top_n: 12,
  email: '',
  query: AgentGlobals.SysQuery,
  outputs: {
    formalized_content: { type: 'string', value: '' },
    json: { type: 'Array<Object>', value: [] },
  },
}

export const initialBGPTValues = {
  query: AgentGlobals.SysQuery,
  top_n: 10,
  days_back: null,
  api_key: '',
  outputs: {
    formalized_content: { type: 'string', value: '' },
    json: { type: 'Array<Object>', value: [] },
  },
}

export const initialCrawlerValues = {
  extract_type: 'markdown',
  query: AgentGlobals.SysQuery,
  outputs: { formalized_content: { type: 'string', value: '' } },
}

export const initialArXivValues = {
  top_n: 12,
  sort_by: 'submittedDate',
  query: AgentGlobals.SysQuery,
  outputs: {
    formalized_content: { type: 'string', value: '' },
    json: { type: 'Array<Object>', value: [] },
  },
}

export const initialQWeatherValues = {
  query: AgentGlobals.SysQuery,
  web_apikey: '',
  user_type: 'free',
  type: 'weather',
  lang: 'zh',
  time_period: 'now',
  outputs: { formalized_content: { type: 'string', value: '' } },
}
