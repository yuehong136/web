import { AgentGlobals } from '../../constant/agent-globals'

export const parsers = [
  'naive',
  'paper',
  'book',
  'presentation',
  'manual',
  'laws',
  'qa',
  'table',
  'resume',
  'picture',
  'one',
  'audio',
  'email',
  'tag',
] as const

export const initialPipelineChunker = {
  inputs: [`{${AgentGlobals.SysFileRefs}}`],
  parser_id: 'naive',
  lang: 'English',
  from_page: 0,
  to_page: 100000000,
  parser_config: {} as Record<string, unknown>,
  outputs: {
    chunks: { type: 'list', value: [] },
    chunks_full: { type: 'list', value: [] },
    summary: { type: 'str', value: '' },
  },
}
