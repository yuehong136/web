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

/** Normalize persisted RAPTOR methods into the API extension contract. */
export function normalizeRaptorConfig(value: unknown): Record<string, unknown> {
  const { clustering_method, tree_builder, ext, ...config } = record(value)
  const extensions = record(ext)
  return {
    ...config,
    ...('prompt' in config && { prompt: withKnownPlaceholder(config.prompt) }),
    ext: {
      ...extensions,
      clustering_method:
        extensions.clustering_method ?? clustering_method ?? 'gmm',
      tree_builder: extensions.tree_builder ?? tree_builder ?? 'raptor',
    },
  }
}
