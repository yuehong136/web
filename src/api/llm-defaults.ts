import * as z from 'zod/mini'
import { apiClient, APIError } from './client'
import { modelDefaultSchema, type ModelType } from './llm-provider-types'

const builtinEmbeddingSchema = z.strictObject({
  model_type: z.literal('embedding'),
  model_id: z.literal(''),
  model_provider: z.literal('Builtin'),
  model_instance: z.literal('default'),
  model_name: z.string().check(
    z.minLength(1),
    z.maxLength(120),
    z.refine((name) => name.trim() === name),
  ),
  enable: z.literal(true),
})
const defaultInventory = z.object({
  models: z.array(modelDefaultSchema),
  builtin_models: z.optional(
    z.array(builtinEmbeddingSchema).check(z.maxLength(1)),
  ),
})

export function createDefaultModelsAPI(rest: { baseURL: string }) {
  const readDefaults = async (
    includeBuiltin: boolean,
    signal?: AbortSignal,
  ) => {
    const response: unknown = await apiClient.get('/v1/models/default', {
      ...rest,
      signal,
      ...(includeBuiltin && { params: { include_builtin: true } }),
    })
    const decoded = defaultInventory.safeParse(response)
    if (
      !decoded.success ||
      new Set(decoded.data.models.map((row) => row.model_type)).size !==
        decoded.data.models.length
    ) {
      throw new APIError(
        502,
        'INVALID_MODEL_INVENTORY',
        'The default model inventory is incomplete or invalid',
      )
    }
    return decoded.data
  }
  return {
    defaults: async (signal?: AbortSignal) =>
      (await readDefaults(false, signal)).models,
    defaultSelections: (signal?: AbortSignal) => readDefaults(true, signal),
    setBuiltinEmbedding: (name: string) =>
      apiClient.patch(
        '/v1/models/default',
        {
          model_type: 'embedding',
          model_provider: 'Builtin',
          model_instance: 'default',
          model_name: name,
        },
        rest,
      ),
    setDefault: (type: ModelType, modelId: string) =>
      apiClient.patch(
        '/v1/models/default',
        { model_type: type, model_id: modelId },
        rest,
      ),
  }
}
