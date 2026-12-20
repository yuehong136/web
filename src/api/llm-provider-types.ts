import { z } from 'zod'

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
// Decode provider inventories and defaults at the HTTP boundary. Keep one
// capability name in the picker, duplicate checks and outgoing updates.
const canonicalType = (value: string) =>
  value === 'vision' ? 'image2text' : value === 'asr' ? 'speech2text' : value
export const responseModelTypeSchema = z
  .string()
  .transform(canonicalType)
  .pipe(modelTypeSchema)
export const modelStatusSchema = z.enum(['active', 'inactive'])
export const modelIdSchema = z.string().regex(/^[0-9a-f]{32}$/)
const capabilities = z
  .array(responseModelTypeSchema)
  .nonempty()
  .refine((types) => new Set(types).size === types.length)
export const providerSchema = z
  .object({
    id: z.string().min(1).optional(),
    name: z.string().min(1),
    model_types: z.array(responseModelTypeSchema),
    status: modelStatusSchema,
    url: z.record(z.string(), z.string()).optional(),
  })
  .passthrough()
export const instanceSchema = z
  .object({
    id: z.string().min(1),
    provider_id: z.string().min(1),
    provider_name: z.string().min(1),
    instance_name: z.string().min(1),
    has_api_key: z.boolean(),
    supports_balance: z.boolean().optional(),
    base_url: z.string(),
    region: z.string(),
    status: modelStatusSchema,
  })
  .passthrough()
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
export const imageParameterSchema: z.ZodType<ImageParameter> = z.lazy(() =>
  z
    .object({
      type: z.string(),
      description: z.string().optional(),
      enum: z.array(z.string()).optional(),
      examples: z.array(z.string()).optional(),
      minimum: z.number().optional(),
      maximum: z.number().optional(),
      maxLength: z.number().optional(),
      properties: z.record(z.string(), imageParameterSchema).optional(),
    })
    .passthrough(),
)
const positiveInteger = z.number().int().positive()
const referenceLimitsSchema = z.object({
  mime_types: z
    .array(z.enum(['image/png', 'image/jpeg', 'image/webp']))
    .nonempty(),
  max_bytes: positiveInteger,
  min_pixels: positiveInteger,
  max_pixels: positiveInteger,
  min_edge: positiveInteger,
  max_ratio: z.number().positive(),
})
export type ImageReferenceLimits = z.infer<typeof referenceLimitsSchema>
export const imageGenerationSchema = z.object({
  parameters: z.record(z.string(), imageParameterSchema),
  mask_encoding: z.enum(['alpha', 'binary', 'grayscale']).optional(),
  max_references: z.number().int().nonnegative().optional(),
  per_request: z.array(z.string()),
  reference_limits: referenceLimitsSchema.optional(),
  size_limits: z
    .object({
      presets: z.array(z.string()),
      min_pixels: positiveInteger,
      max_pixels: positiveInteger,
      max_ratio: z.number().positive(),
      step: positiveInteger,
      max_edge: positiveInteger.nullable(),
    })
    .optional(),
  layout_background: z.boolean().optional(),
  edit_modes: z
    .array(z.enum(['whole', 'markup', 'mask']))
    .optional()
    .catch(undefined),
  layer_limits: z
    .object({
      reference: referenceLimitsSchema.optional(),
      sizes: z.array(z.string()).nonempty(),
      max_outputs: positiveInteger,
      default_max_outputs: positiveInteger,
    })
    .optional(),
  transparent_requires_reference: z.boolean().optional(),
  // Switches that, once a tool turns one on, leave no parameter to the chat
  // model. Absent on older backends.
  per_request_unless: z.array(z.string()).optional(),
})
export type ImageGenerationSpec = z.infer<typeof imageGenerationSchema>
export const tenantModelSchema = z
  .object({
    id: modelIdSchema,
    tenant_id: z.string().min(1).optional(),
    name: z.string().min(1),
    provider_id: z.string().min(1),
    provider_name: z.string().min(1),
    instance_id: z.string().min(1),
    instance_name: z.string().min(1),
    model_types: capabilities,
    status: modelStatusSchema,
    effective_status: modelStatusSchema,
    extra: z
      .object({ verify: z.enum(['success', 'fail', 'unknown']).optional() })
      .optional(),
    max_tokens: z.number().int().nonnegative().safe(),
    is_tools: z.boolean(),
    image_generation: imageGenerationSchema.optional(),
  })
  .passthrough()
export const modelDefaultSchema = z
  .object({
    model_type: responseModelTypeSchema,
    model_id: z.union([modelIdSchema, z.literal('')]),
    model_provider: z.string().nullable(),
    model_instance: z.string().nullable(),
    model_name: z.string().nullable(),
    enable: z.boolean(),
  })
  .passthrough()
export type ModelProvider = z.infer<typeof providerSchema>
export type ModelInstance = z.infer<typeof instanceSchema>
export type TenantModel = z.infer<typeof tenantModelSchema>
export type ModelDefault = z.infer<typeof modelDefaultSchema>
/** Discovery describes unregistered candidates, never callable tenant model IDs. */
export const discoveredModelSchema = z.object({
  model_name: z
    .string()
    .min(1)
    .refine((name) => name.trim() === name && !!name.trim()),
  display_name: z.string().min(1),
  model_types: capabilities,
  max_tokens: z.number().int().nonnegative().safe(),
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
  model_name: string
  model_types: ModelType[]
  max_tokens: number
  is_tools: boolean
}

/** Metadata is independent of tenant IDs. Static types include modalities beyond the registration enum. */
const catalogName = z
  .string()
  .min(1)
  .refine((value) => value === value.trim())
const limit = z.number().int().nonnegative().safe()
/** One provider's preset for a catalog model, under the name that provider uses. */
const catalogOfferSchema = z.object({
  provider_name: catalogName,
  region: z.string(),
  model_name: catalogName,
  model_types: z.array(catalogName.transform(canonicalType)).nonempty(),
  max_tokens: limit,
  is_tools: z.boolean(),
})
export type CatalogOffer = z.infer<typeof catalogOfferSchema>
export const catalogModelSchema = z.object({
  name: catalogName,
  model_types: z.array(catalogName.transform(canonicalType)).nonempty(),
  alias: z.array(catalogName).default([]),
  max_tokens: limit.optional(),
  max_completion_tokens: limit.optional(),
  max_dimension: limit.optional(),
  dimensions: z.array(limit).optional(),
  max_documents: limit.optional(),
  max_chars: limit.optional(),
  thinking: z
    .object({ default_value: z.boolean(), clear_thinking: z.boolean() })
    .optional(),
  is_tools: z.boolean().optional(),
  // The whole catalog lists every provider offering a model; a provider's own catalog does not.
  providers: z.array(catalogOfferSchema).optional(),
})
export type CatalogModel = z.infer<typeof catalogModelSchema>
export const providerPresetSchema = z.object({
  model_name: catalogName,
  model_types: capabilities,
  max_tokens: limit,
  is_tools: z.boolean(),
})
