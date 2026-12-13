import { AgentGlobals } from './agent-globals'

export const initialKeenableValues = {
  query: AgentGlobals.SysQuery,
  mode: 'pro',
  use_server_key: false,
  site: '',
  top_n: 10,
  outputs: {
    formalized_content: { value: '', type: 'string' },
    json: { value: [], type: 'Array<Object>' },
  },
}
