import { AgentGlobals } from './agent-globals'

export const initialQueritValues = {
  api_key: '',
  query: AgentGlobals.SysQuery,
  count: 10,
  chunks_per_doc: 3,
  time_range: '',
  site_include: [] as string[],
  site_exclude: [] as string[],
  country_include: [] as string[],
  language_include: [] as string[],
  outputs: {
    formalized_content: { value: '', type: 'string' },
    json: { value: {}, type: 'object' },
  },
}

// The Agent supplies a query per call. Output descriptors belong to a canvas node.
export function queritToolSettings() {
  const { query: _query, outputs: _outputs, ...settings } = initialQueritValues
  return structuredClone(settings)
}
