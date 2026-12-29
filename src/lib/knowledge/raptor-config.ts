import { z } from 'zod'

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

const summaryFields = {
  prompt: z.string().trim().min(1).optional(),
  max_token: z
    .number()
    .int()
    .min(512)
    .max(2048)
    .default(summaryDefaults.max_token),
  clustering_threshold: z
    .number()
    .min(0)
    .max(1)
    .default(summaryDefaults.clustering_threshold),
  clustering_ratio: z
    .number()
    .min(0)
    .max(1)
    .default(summaryDefaults.clustering_ratio),
}

export const treeSettings = z.strictObject({
  ...summaryFields,
  rechunk: z.boolean().optional(),
  max_errors: z.number().int().positive().optional(),
})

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
  use_raptor: z.boolean().default(false),
  scope: z.enum(['dataset', 'file']).default('file'),
  auto_disable_for_structured_data: z.boolean().optional(),
  do_raptor: z.boolean().optional(),
})

const currentOptions = (config: Record<string, unknown>) =>
  !Object.keys(config).some((key) => retired.has(key))

export const raptorSchema = parserFields.refine(currentOptions)
export const raptorPatch = parserFields.partial().refine(currentOptions)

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
