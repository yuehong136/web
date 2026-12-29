const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

/**
 * The service fills in `{cluster_content}` alone and fails on any other name.
 * The default here used to say `{content}`, so stored prompts still do.
 */
const withKnownPlaceholder = (prompt: unknown) =>
  typeof prompt === 'string' && !prompt.includes('{cluster_content}')
    ? prompt.replaceAll('{content}', '{cluster_content}')
    : prompt

/** Only the parser and its two named sections used extension wrappers.
 * Preserve arbitrary pipeline node IDs and their private configurations.
 */
export function directParserConfig(input: Record<string, unknown>) {
  const result = { ...input }
  delete result.ext
  for (const key of ['raptor', 'graphrag']) {
    const section = record(result[key])
    if ('ext' in section) {
      const fields = { ...section }
      delete fields.ext
      result[key] = fields
    }
  }
  return result
}

export function normalizeRaptorConfig(value: unknown): Record<string, unknown> {
  const config = { ...record(value) }
  delete config.ext
  return {
    ...config,
    ...('prompt' in config && { prompt: withKnownPlaceholder(config.prompt) }),
    clustering_method: config.clustering_method ?? 'gmm',
    tree_builder: config.tree_builder ?? 'raptor',
  }
}
