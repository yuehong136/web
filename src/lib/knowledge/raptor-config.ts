import * as z from 'zod/mini'

export const DefaultRaptorPrompt = `Summarize the paragraphs below without inventing facts or changing numbers.
Output exactly two parts in the same language as the source:
1. First line: a concise title only.
2. Following lines: a concise summary of the content.
Do not output labels, Markdown headings, bullet points, or any other commentary.

Paragraphs:
{cluster_content}`

export const summaryDefaults = {
  max_token: 512,
  clustering_threshold: 0.3,
  clustering_ratio: 0.5,
}

// Dataset lists share this validation with the editor on the initial route.
const ratio = (fallback: number) =>
  z._default(z.number().check(z.gte(0), z.lte(1)), fallback)

const summaryFields = {
  prompt: z.optional(z.string().check(z.trim(), z.minLength(1))),
  max_token: z._default(
    z.int().check(z.gte(512), z.lte(2048)),
    summaryDefaults.max_token,
  ),
  clustering_threshold: ratio(summaryDefaults.clustering_threshold),
  clustering_ratio: ratio(summaryDefaults.clustering_ratio),
}

export const treeSettings = z.strictObject({
  ...summaryFields,
  rechunk: z.optional(z.boolean()),
  max_errors: z.optional(z.int().check(z.positive())),
})
export const optionalTreeSettings = z.optional(treeSettings)

const retired = new Set([
  'clustering_method',
  'tree_builder',
  'cluster_percentile',
  'tree_order',
  'threshold',
  'max_cluster',
  'random_seed',
  'psi_bucket_size',
  'psi_exact_max_leaves',
  'ext',
])

const parserFields = z.looseObject({
  ...summaryFields,
  use_raptor: z._default(z.boolean(), false),
  scope: z._default(z.enum(['dataset', 'file']), 'file'),
  auto_disable_for_structured_data: z.optional(z.boolean()),
  do_raptor: z.optional(z.boolean()),
})

const currentOptions = (config: Record<string, unknown>) =>
  !Object.keys(config).some((key) => retired.has(key))

export const raptorSchema = parserFields.check(z.refine(currentOptions))
export const raptorPatch = z
  .partial(parserFields)
  .check(z.refine(currentOptions))

/** Validate the original payload before transport. Do not fill in missing
 * fields on a partial update or change settings owned by pipeline nodes. */
export function directParserConfig(input: Record<string, unknown>) {
  const result = { ...input }
  if (Object.hasOwn(result, 'raptor')) raptorPatch.parse(result.raptor)
  delete result.ext
  const graph = result.graphrag
  if (
    graph &&
    typeof graph === 'object' &&
    !Array.isArray(graph) &&
    'ext' in graph
  ) {
    const { ext: _ext, ...fields } = graph
    result.graphrag = fields
  }
  return result
}
