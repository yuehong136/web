// Every page with a model picker loads these schemas before it can show one.
// `zod/mini` checks the same rules and spares those pages the builder methods
// of the full `zod` (10 KB gzip), so do not import that here. The schemas
// still nest in full `zod` ones: wrap them, as in `z.nullable(modelIdSchema)`.
import * as z from 'zod/mini'

export const modelTypeSchema = z.enum([
  'chat',
  'embedding',
  'rerank',
  'image2text',
  'tts',
  'speech2text',
  'ocr',
  'image_generation',
  'video_generation',
])
export type ModelType = z.infer<typeof modelTypeSchema>
/** What a model can do: one capability at least, in canonical names. */
export const modelTypesSchema = z.array(modelTypeSchema).check(z.minLength(1))
// Decode provider inventories and defaults at the HTTP boundary. Keep one
// capability name in the picker, duplicate checks and outgoing updates.
const canonicalType = (value: string) =>
  value === 'vision' ? 'image2text' : value === 'asr' ? 'speech2text' : value
export const responseModelTypeSchema = z.pipe(
  z.pipe(z.string(), z.transform(canonicalType)),
  modelTypeSchema,
)
export const modelStatusSchema = z.enum(['active', 'inactive'])
export const modelIdSchema = z.string().check(z.regex(/^[0-9a-f]{32}$/))
const text = z.string().check(z.minLength(1))
const optionalText = z.optional(z.string())
const count = z.int().check(z.nonnegative())
const registeredTypes = z
  .array(responseModelTypeSchema)
  .check(z.refine((types) => new Set(types).size === types.length))
const capabilities = registeredTypes.check(z.minLength(1))
export const providerSchema = z.looseObject({
  id: z.optional(text),
  name: text,
  model_types: z.array(responseModelTypeSchema),
  status: modelStatusSchema,
  url: z.optional(z.record(z.string(), z.string())),
})
export const instanceSchema = z.looseObject({
  id: text,
  provider_id: text,
  provider_name: text,
  instance_name: text,
  has_api_key: z.boolean(),
  provider_settings: z.optional(
    z.record(z.string(), z.union([z.boolean(), z.string()])),
  ),
  supports_balance: z.optional(z.boolean()),
  base_url: z.string(),
  region: z.string(),
  status: modelStatusSchema,
})
// Creation responses must identify the exact row to edit after the list refresh.
export const savedInstanceSchema = (name: string) =>
  z.extend(instanceSchema, {
    id: modelIdSchema,
    instance_name: z.literal(name),
    status: z.literal('active'),
  })

export const draftInstanceSchema = (provider: string, name: string) =>
  z.extend(instanceSchema, {
    id: modelIdSchema,
    provider_name: z.literal(provider),
    instance_name: z.literal(name),
    status: z.literal('inactive'),
    has_api_key: z.literal(false),
  })

// What an image generation model takes besides the prompt, as the server
// lists it: JSON Schema properties by parameter name, and the names a chat
// model may decide for each request when a tool leaves them unset. An object
// parameter lists its own members the same way.
export type ImageParameter = {
  type: string
  description?: string
  enum?: string[]
  examples?: string[]
  minimum?: number
  maximum?: number
  maxLength?: number
  properties?: Record<string, ImageParameter>
}
export const imageParameterSchema: z.ZodMiniType<ImageParameter> = z.lazy(() =>
  z.looseObject({
    type: z.string(),
    description: optionalText,
    enum: z.optional(z.array(z.string())),
    examples: z.optional(z.array(z.string())),
    minimum: z.optional(z.number()),
    maximum: z.optional(z.number()),
    maxLength: z.optional(z.number()),
    properties: z.optional(z.record(z.string(), imageParameterSchema)),
  }),
)
const positiveInteger = z.int().check(z.positive())
const ratio = z.number().check(z.positive())
const referenceLimitsSchema = z.object({
  mime_types: z
    .array(z.enum(['image/png', 'image/jpeg', 'image/webp']))
    .check(z.minLength(1)),
  max_bytes: positiveInteger,
  min_pixels: positiveInteger,
  max_pixels: positiveInteger,
  min_edge: positiveInteger,
  max_ratio: ratio,
})
export type ImageReferenceLimits = z.infer<typeof referenceLimitsSchema>
export const imageGenerationSchema = z.object({
  parameters: z.record(z.string(), imageParameterSchema),
  mask_encoding: z.optional(z.enum(['alpha', 'binary', 'grayscale'])),
  max_references: z.optional(count),
  per_request: z.array(z.string()),
  reference_limits: z.optional(referenceLimitsSchema),
  size_limits: z.optional(
    z.object({
      presets: z.array(z.string()),
      min_pixels: positiveInteger,
      max_pixels: positiveInteger,
      max_ratio: ratio,
      step: positiveInteger,
      max_edge: z.nullable(positiveInteger),
    }),
  ),
  layout_background: z.optional(z.boolean()),
  edit_modes: z.catch(
    z.optional(z.array(z.enum(['whole', 'markup', 'mask']))),
    undefined,
  ),
  layer_limits: z.optional(
    z.object({
      reference: z.optional(referenceLimitsSchema),
      sizes: z.array(z.string()).check(z.minLength(1)),
      max_outputs: positiveInteger,
      default_max_outputs: positiveInteger,
    }),
  ),
  transparent_requires_reference: z.optional(z.boolean()),
  // Switches that, once a tool turns one on, leave no parameter to the chat
  // model. Absent on older backends.
  per_request_unless: z.optional(z.array(z.string())),
})
export type ImageGenerationSpec = z.infer<typeof imageGenerationSchema>
// Parser settings can be edited independently of the connection secret.
// Parse a dedicated set of fields so saved verification state is never resubmitted.
const soMarkFields = {
  somark_image_format: z.optional(z.enum(['url', 'base64', 'none'])),
  somark_formula_format: z.optional(z.enum(['latex', 'mathml', 'ascii'])),
  somark_table_format: z.optional(z.enum(['html', 'markdown', 'image'])),
  somark_cs_format: z.optional(z.literal('image')),
  somark_enable_text_cross_page: z.optional(z.boolean()),
  somark_enable_table_cross_page: z.optional(z.boolean()),
  somark_enable_title_level_recognition: z.optional(z.boolean()),
  somark_enable_inline_image: z.optional(z.boolean()),
  somark_enable_table_image: z.optional(z.boolean()),
  somark_enable_image_understanding: z.optional(z.boolean()),
  somark_keep_header_footer: z.optional(z.boolean()),
}
export const soMarkOptionsSchema = z.object(soMarkFields)
export const tenantModelSchema = z
  .looseObject({
    id: modelIdSchema,
    tenant_id: z.optional(text),
    name: text,
    provider_id: text,
    provider_name: text,
    instance_id: text,
    instance_name: text,
    model_types: registeredTypes,
    status: modelStatusSchema,
    effective_status: modelStatusSchema,
    extra: z.optional(
      z.object({
        ...soMarkFields,
        is_tools: z.optional(z.boolean()),
        thinking: z.optional(z.boolean()),
        verify: z.optional(z.enum(['success', 'fail', 'unknown'])),
      }),
    ),
    max_tokens: count,
    is_tools: z.boolean(),
    image_generation: z.optional(imageGenerationSchema),
  })
  .check(
    z.refine(
      (row) =>
        row.model_types.length > 0 || row.effective_status === 'inactive',
    ),
  )
export const modelDefaultSchema = z.looseObject({
  model_type: responseModelTypeSchema,
  model_id: z.union([modelIdSchema, z.literal('')]),
  model_provider: z.nullable(z.string()),
  model_instance: z.nullable(z.string()),
  model_name: z.nullable(z.string()),
  enable: z.boolean(),
})
export type ModelProvider = z.infer<typeof providerSchema>
export type ModelInstance = z.infer<typeof instanceSchema>
export type TenantModel = z.infer<typeof tenantModelSchema>
export type ModelDefault = z.infer<typeof modelDefaultSchema>
/** Discovery describes unregistered candidates, never callable tenant model IDs. */
export const discoveredModelSchema = z.object({
  model_name: z.string().check(
    z.minLength(1),
    z.refine((name) => name.trim() === name && !!name.trim()),
  ),
  display_name: text,
  model_types: capabilities,
  max_tokens: count,
  max_output: z.optional(count),
  is_tools: z.boolean(),
  features: z.array(z.string()),
  source: z.enum(['static', 'remote']),
})
export type DiscoveredModel = z.infer<typeof discoveredModelSchema>
export interface ModelDiscoveryInput {
  api_key: string
  base_url: string
  region: string
}
export interface ModelDiscoveryPage {
  items: DiscoveredModel[]
  total: number
  page: number
  page_size: number
}
export interface ConnectionCandidate {
  api_key: string
  base_url: string
  region: string
  model_ids?: string[]
  custom_model?: InstanceModelInput
  custom_models?: InstanceModelInput[]
}
export interface InstanceInput extends ConnectionCandidate {
  instance_name: string
}
export interface InstanceUpdate {
  instance_name?: string
  api_key?: string
  base_url?: string
  region?: string
  status?: 'active' | 'inactive'
  clear_api_key?: boolean
}
export interface InstanceModelInput {
  extra?: z.infer<typeof soMarkOptionsSchema>
  model_name: string
  model_types: ModelType[]
  max_tokens: number
  is_tools: boolean
}

/** Metadata is independent of tenant IDs. Static types include modalities beyond the registration enum. */
const catalogName = z.string().check(
  z.minLength(1),
  z.refine((value) => value === value.trim()),
)
const catalogTypes = z
  .array(z.pipe(catalogName, z.transform(canonicalType)))
  .check(z.minLength(1))
// A response from an older API cannot be treated as a model with unknown limits.
const catalogLimits = {
  max_output: z.optional(count),
  max_tokens: z.optional(z.never()),
  max_completion_tokens: z.optional(z.never()),
  content_length: z.optional(z.never()),
}
/** One provider's preset for a catalog model, under the name that provider uses. */
const catalogOfferSchema = z.object({
  provider_name: catalogName,
  region: z.string(),
  model_name: catalogName,
  model_types: catalogTypes,
  ...catalogLimits,
  context_length: count,
  is_tools: z.boolean(),
})
export type CatalogOffer = z.infer<typeof catalogOfferSchema>
export const catalogModelSchema = z.object({
  name: catalogName,
  model_types: catalogTypes,
  alias: z._default(z.array(catalogName), []),
  ...catalogLimits,
  context_length: z.optional(count),
  max_dimension: z.optional(count),
  dimensions: z.optional(z.array(count)),
  max_documents: z.optional(count),
  max_chars: z.optional(count),
  thinking: z.optional(
    z.object({ default_value: z.boolean(), clear_thinking: z.boolean() }),
  ),
  is_tools: z.optional(z.boolean()),
  // The whole catalog lists every provider offering a model; a provider's own catalog does not.
  providers: z.optional(z.array(catalogOfferSchema)),
})
export type CatalogModel = z.infer<typeof catalogModelSchema>
export const providerPresetSchema = z.object({
  model_name: catalogName,
  model_types: capabilities,
  ...catalogLimits,
  context_length: count,
  is_tools: z.boolean(),
})

/** One complete, versioned inventory. Never reconcile a partial provider page. */
const catalogSnapshot = z.object({
  instance_id: modelIdSchema,
  version: z.string().check(z.regex(/^[a-f0-9]{64}$/)),
  supports_remote: z.boolean(),
  remote: z.boolean(),
  total: count,
  items: z.array(discoveredModelSchema),
})
export type InstanceCatalog = z.infer<typeof catalogSnapshot>
export const instanceCatalogSchema = (instance: string, remote: boolean) =>
  catalogSnapshot.check(
    z.refine(
      (data) =>
        data.instance_id === instance &&
        data.remote === remote &&
        (remote
          ? data.supports_remote
          : data.items.every((row) => row.source === 'static')) &&
        data.items.length === data.total &&
        new Set(data.items.map((row) => row.model_name)).size === data.total,
    ),
  )
export type ModelImport = Pick<InstanceCatalog, 'remote' | 'version'> & {
  models: InstanceModelInput[]
}
export const modelImportResultSchema = (
  instance: string,
  requested: string[],
) =>
  z
    .object({
      instance_id: modelIdSchema,
      added: z.array(tenantModelSchema),
      skipped: z.array(text),
    })
    .check(
      z.refine(({ instance_id, added, skipped }) => {
        const names = new Set([...added.map((row) => row.name), ...skipped])
        return (
          instance_id === instance &&
          added.every((row) => row.instance_id === instance) &&
          new Set(added.map((row) => row.id)).size === added.length &&
          names.size === added.length + skipped.length &&
          names.size === requested.length &&
          requested.every((name) => names.has(name))
        )
      }),
    )

const requestId = z.string().check(z.regex(/^[a-zA-Z0-9_-]{1,256}$/))
export const aimlapiStartSchema = z.union([
  z.object({ status: z.literal('disabled') }),
  z
    .object({
      request_id: requestId,
      verification_uri: z.string(),
      interval: z.int().check(z.gte(1), z.lte(60)),
      expires_in: z.int().check(z.gte(1), z.lte(3600)),
      requested_usd_limit_minor: z.int().check(z.nonnegative()),
    })
    .check(
      z.refine(({ request_id, verification_uri }) => {
        // Compare the full URL. Parsing its origin alone would tolerate
        // credentials, alternate ports and unexpected query parameters.
        const prefix = `https://aimlapi.com/agent/authorize?request=${request_id}&source=`
        if (!verification_uri.startsWith(prefix)) return false
        const source = new URLSearchParams(
          'source=' + verification_uri.slice(prefix.length),
        ).get('source')
        return (
          !!source &&
          /^[A-Za-z0-9][A-Za-z0-9._:+/-]{0,127}$/.test(source) &&
          verification_uri === prefix + encodeURIComponent(source)
        )
      }),
    ),
])
export const aimlapiPollSchema = z.union([
  z.object({
    status: z.literal('ready'),
    api_key: z.string().check(z.regex(/^[^\s]{1,4096}$/)),
  }),
  z.object({ status: z.enum(['pending', 'expired', 'denied', 'cancelled']) }),
])
