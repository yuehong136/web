import { verifiedModel } from './provider-verification'
import * as z from 'zod/mini'
import { API_BASE_URL } from '@/constants'
import { apiClient, APIError } from './client'
import { createDefaultModelsAPI } from './llm-defaults'
import {
  aimlapiStartSchema,
  aimlapiPollSchema,
  catalogModelSchema,
  providerPresetSchema,
  type CatalogModel,
  providerSchema,
  modelIdSchema,
  type TenantModel,
  instanceSchema,
  draftInstanceSchema,
  savedInstanceSchema,
  instanceCatalogSchema,
  modelImportResultSchema,
  type ModelImport,
  tenantModelSchema,
  soMarkOptionsSchema,
  discoveredModelSchema,
  type InstanceInput,
  type ConnectionCandidate,
  type InstanceUpdate,
  type InstanceModelInput,
  type ModelDiscoveryInput,
  type ModelDiscoveryPage,
} from './llm-provider-types'

const count = z.int().check(z.nonnegative())
const taskId = z.string().check(z.regex(/^[A-Za-z0-9_-]{1,256}$/))
const taskResult = z.union([
  z.object({
    task_id: taskId,
    status: z.enum(['pending', 'queued', 'running', 'processing']),
    segments: z.optional(z.array(z.never()).check(z.maxLength(0))),
  }),
  z.object({
    task_id: taskId,
    status: z.literal('success'),
    segments: z
      .array(
        z.object({
          index: count,
          content: z.string().check(z.refine((value) => !!value.trim())),
        }),
      )
      .check(
        z.minLength(1),
        z.refine(
          (rows) => new Set(rows.map((row) => row.index)).size === rows.length,
        ),
      ),
  }),
])
const currency = z.string().check(z.regex(/^[A-Z]{3}$/))
const balanceSchema = z.union([
  z.object({
    balance: z.number(),
    currency,
    is_available: z.optional(z.boolean()),
    balance_infos: z.optional(
      z
        .array(
          z.object({
            currency,
            total_balance: z.number(),
            granted_balance: z.optional(z.number()),
            topped_up_balance: z.optional(z.number()),
          }),
        )
        .check(
          z.minLength(1),
          z.refine(
            (rows) =>
              new Set(rows.map((row) => row.currency)).size === rows.length,
          ),
        ),
    ),
  }),
  z.object({
    total_quota: z.number(),
    total_used_quota: z.optional(z.number()),
    request_count: z.optional(count),
  }),
  z.object({ credit: z.number() }),
])
export type ProviderBalance = z.infer<typeof balanceSchema>

const providerPath = (name: string) =>
  `/v1/providers/${encodeURIComponent(name)}`
const instancePath = (provider: string, instance: string) =>
  `${providerPath(provider)}/instances/${encodeURIComponent(instance)}`
function invalid(): never {
  throw new APIError(
    502,
    'INVALID_MODEL_INVENTORY',
    'The model inventory is incomplete or invalid',
  )
}

function confirmedModel(
  value: unknown,
  instance: string,
  input: InstanceModelInput,
  id?: string,
) {
  const row = tenantModelSchema.safeParse(value)
  if (
    !row.success ||
    (row.data.instance_id !== instance &&
      (modelIdSchema.safeParse(instance).success ||
        row.data.instance_name !== instance)) ||
    (id !== undefined && row.data.id !== id) ||
    row.data.name !== input.model_name ||
    row.data.max_tokens !== input.max_tokens ||
    row.data.is_tools !== input.is_tools ||
    Object.entries(soMarkOptionsSchema.parse(input.extra ?? {})).some(
      ([key, value]) =>
        row.data.extra?.[
          key as keyof NonNullable<InstanceModelInput['extra']>
        ] !== value,
    ) ||
    row.data.model_types.length !== input.model_types.length ||
    !input.model_types.every((type) => row.data.model_types.includes(type))
  )
    invalid()
  return row.data
}

/** A partial page must never become an authoritative model or credential inventory. */
function createInventory(rest: { baseURL: string }) {
  return async function inventory<T>(
    path: string,
    schema: z.ZodMiniType<T>,
    identity: (row: T) => string,
    params: Record<string, unknown> = {},
    signal?: AbortSignal,
  ): Promise<T[]> {
    const isOwner = apiClient.captureOwner()
    const items: T[] = [],
      seen = new Set<string>()
    let total: number | undefined
    for (let page = 1; ; page++) {
      if (!isOwner() || signal?.aborted)
        throw new DOMException('Request superseded', 'AbortError')
      const response: unknown = await apiClient.get(path, {
        ...rest,
        signal,
        params: { ...params, page, page_size: 100 },
      })
      if (!isOwner() || signal?.aborted)
        throw new DOMException('Request superseded', 'AbortError')
      const decoded = z
        .object({
          items: z.array(schema).check(z.maxLength(100)),
          total: count,
          page: z.literal(page),
          page_size: z.literal(100),
        })
        .safeParse(response)
      if (!decoded.success) invalid()
      const data = decoded.data
      if (total !== undefined && data.total !== total) invalid()
      total = data.total
      for (const row of data.items) {
        const key = identity(row)
        if (seen.has(key)) invalid()
        seen.add(key)
        items.push(row)
      }
      if (items.length > total || (!data.items.length && items.length < total))
        invalid()
      if (items.length === total) return items
      if (data.items.length !== 100) invalid()
    }
  }
}

export function createModelProvidersAPI(origin = API_BASE_URL) {
  const rest = { baseURL: `${origin}/api` }
  const inventory = createInventory(rest)
  return {
    async startAimlapiAuthorization(signal: AbortSignal) {
      const response: unknown = await apiClient.post(
        '/v1/llm/aimlapi/authorize/start',
        {},
        { ...rest, signal, cache: 'no-store', timeout: 20000 },
      )
      const parsed = aimlapiStartSchema.safeParse(response)
      if (!parsed.success) invalid()
      return parsed.data
    },
    async pollAimlapiAuthorization(requestId: string, signal: AbortSignal) {
      const response: unknown = await apiClient.post(
        '/v1/llm/aimlapi/authorize/poll',
        { request_id: requestId },
        { ...rest, signal, cache: 'no-store', timeout: 20000 },
      )
      const parsed = aimlapiPollSchema.safeParse(response)
      if (!parsed.success) invalid()
      return parsed.data
    },
    async catalog(
      provider: string,
      region: string,
      signal?: AbortSignal,
    ): Promise<CatalogModel[]> {
      if (provider) {
        const rows = await inventory(
          `${providerPath(provider)}/models`,
          providerPresetSchema,
          (row) => row.model_name,
          { region },
          signal,
        )
        return rows.map(({ model_name, ...row }) => ({
          ...row,
          name: model_name,
          alias: [],
        }))
      }
      const response: unknown = await apiClient.get('/v1/all-models', {
        ...rest,
        signal,
        withEnvelope: true,
      })
      const parsed = z
        .object({
          total: count,
          data: z.array(catalogModelSchema),
        })
        .safeParse(response)
      if (!parsed.success || parsed.data.total !== parsed.data.data.length)
        invalid()
      const names = new Set<string>()
      for (const row of parsed.data.data) {
        for (const name of [row.name, ...row.alias]) {
          const key = name.toLowerCase()
          if (names.has(key)) invalid()
          names.add(key)
        }
      }
      return parsed.data.data
    },
    async catalogDetail(
      provider: string,
      region: string,
      name: string,
      signal?: AbortSignal,
    ): Promise<CatalogModel> {
      if (provider) {
        const response: unknown = await apiClient.get(
          `${providerPath(provider)}/models/${encodeURIComponent(name)}`,
          { ...rest, signal, params: { region } },
        )
        const parsed = z
          .extend(catalogModelSchema, {
            provider_name: z.literal(provider),
            region: z.literal(region),
            name: z.literal(name),
            is_tools: z.boolean(),
            context_length: count,
          })
          .safeParse(response)
        if (!parsed.success) invalid()
        return parsed.data
      }
      const selector = btoa(
        String.fromCharCode(...new TextEncoder().encode(name)),
      )
      const response: unknown = await apiClient.get(
        `/v1/all-models/${encodeURIComponent(selector)}`,
        { ...rest, signal },
      )
      const parsed = catalogModelSchema.safeParse(response)
      if (
        !parsed.success ||
        ![parsed.data.name, ...parsed.data.alias].some(
          (key) => key.toLowerCase() === name.toLowerCase(),
        )
      )
        invalid()
      return parsed.data
    },
    discoverModels: async (
      provider: string,
      input: ModelDiscoveryInput,
      page = 1,
      signal?: AbortSignal,
    ): Promise<ModelDiscoveryPage> => {
      const isOwner = apiClient.captureOwner()
      if (!Number.isSafeInteger(page) || page < 1) invalid()
      const response: unknown = await apiClient.post(
        `${providerPath(provider)}/models/discovery`,
        input,
        { ...rest, signal, params: { page, page_size: 100 } },
      )
      if (!isOwner() || signal?.aborted)
        throw new DOMException('Request superseded', 'AbortError')
      const parsed = z
        .object({
          items: z.array(discoveredModelSchema).check(z.maxLength(100)),
          total: count,
          page: z.literal(page),
          page_size: z.literal(100),
        })
        .safeParse(response)
      if (!parsed.success) invalid()
      const data = parsed.data
      const names = data.items.map((item) => item.model_name)
      if (
        new Set(names).size !== names.length ||
        data.items.length > Math.max(0, data.total - (page - 1) * 100) ||
        data.items.length !==
          Math.min(100, Math.max(0, data.total - (page - 1) * 100))
      )
        invalid()
      return data
    },
    providers: (available = false, signal?: AbortSignal) =>
      inventory(
        '/v1/providers',
        providerSchema,
        (row) => row.name,
        { available },
        signal,
      ),
    createProvider: (name: string) =>
      apiClient.put('/v1/providers', { provider_name: name }, rest),
    deleteProvider: (name: string) =>
      apiClient.delete(providerPath(name), rest),
    instances: (provider: string, signal?: AbortSignal) =>
      inventory(
        `${providerPath(provider)}/instances`,
        instanceSchema,
        (row) => row.id,
        {},
        signal,
      ),
    instanceCatalog: async (
      provider: string,
      instance: string,
      remote: boolean,
      signal?: AbortSignal,
    ) => {
      const path = `${instancePath(provider, instance)}/model-catalog`
      const options = {
        ...rest,
        signal,
        cache: 'no-store' as const,
        timeout: 45000,
      }
      const response: unknown = remote
        ? await apiClient.post(path, {}, options)
        : await apiClient.get(path, options)
      const parsed = instanceCatalogSchema(instance, remote).safeParse(response)
      if (!parsed.success) invalid()
      return parsed.data
    },
    importModels: async (
      provider: string,
      instance: string,
      input: ModelImport,
    ) => {
      const response: unknown = await apiClient.post(
        `${instancePath(provider, instance)}/model-imports`,
        input,
        { ...rest, cache: 'no-store', timeout: 45000 },
      )
      const parsed = modelImportResultSchema(
        instance,
        input.models.map((model) => model.model_name),
      ).safeParse(response)
      if (!parsed.success) invalid()
      return parsed.data
    },
    instanceBalance: async (
      provider: string,
      instance: string,
      signal?: AbortSignal,
    ): Promise<ProviderBalance> => {
      const response: unknown = await apiClient.get(
        `${instancePath(provider, instance)}/balance`,
        { ...rest, signal, cache: 'no-store', responseContract: 'rest200' },
      )
      const parsed = balanceSchema.safeParse(response)
      if (!parsed.success) invalid()
      return parsed.data
    },
    instanceTask: async (
      provider: string,
      instance: string,
      id: string,
      signal?: AbortSignal,
    ) => {
      if (!taskId.safeParse(id).success) invalid()
      const response: unknown = await apiClient.get(
        `${instancePath(provider, instance)}/tasks/${encodeURIComponent(id)}`,
        { ...rest, signal, cache: 'no-store', responseContract: 'rest200' },
      )
      const parsed = taskResult.safeParse(response)
      if (!parsed.success || parsed.data.task_id !== id) invalid()
      return parsed.data
    },
    instanceTasks: async (
      provider: string,
      instance: string,
      signal?: AbortSignal,
    ) => {
      const response: unknown = await apiClient.get(
        `${instancePath(provider, instance)}/tasks`,
        {
          ...rest,
          signal,
          cache: 'no-store',
          responseContract: 'rest200',
        },
      )
      const parsed = z
        .array(
          z.object({
            task_id: taskId,
            status: z.enum([
              'pending',
              'queued',
              'running',
              'processing',
              'success',
              'failed',
              'cancelled',
            ]),
          }),
        )
        .safeParse(response)
      if (
        !parsed.success ||
        new Set(parsed.data.map((task) => task.task_id)).size !==
          parsed.data.length
      )
        invalid()
      return parsed.data
    },
    verifyConnection: async (
      provider: string,
      candidate: ConnectionCandidate,
      signal?: AbortSignal,
    ) => {
      const response: unknown = await apiClient.post(
        `${providerPath(provider)}/connection`,
        candidate,
        { ...rest, signal },
      )
      return verifiedModel(response, candidate)
    },
    verifyInstance: async (
      provider: string,
      instance: string,
      model?: Pick<TenantModel, 'id' | 'name' | 'model_types'>,
      signal?: AbortSignal,
    ) => {
      const result = verifiedModel(
        await apiClient.get(`${instancePath(provider, instance)}/connection`, {
          ...rest,
          signal,
          ...(model && { params: { model_id: modelIdSchema.parse(model.id) } }),
          cache: 'no-store',
        }),
      )
      if (
        model &&
        (result.model_name !== model.name ||
          !model.model_types.includes(result.model_type))
      )
        invalid()
      return result
    },
    createDraft: async (provider: string, name: string) => {
      const draft = draftInstanceSchema(provider, name).safeParse(
        await apiClient.post(
          `${providerPath(provider)}/instances`,
          { instance_name: name },
          rest,
        ),
      )
      if (!draft.success) invalid()
      return draft.data
    },
    createInstance: async (
      provider: string,
      input: InstanceInput,
      signal?: AbortSignal,
    ) => {
      const created = savedInstanceSchema(input.instance_name).safeParse(
        await apiClient.post(`${providerPath(provider)}/instances`, input, {
          ...rest,
          signal,
        }),
      )
      if (!created.success) invalid()
      return created.data
    },
    updateInstance: (
      provider: string,
      instance: string,
      input: InstanceUpdate,
    ) => apiClient.put(instancePath(provider, instance), input, rest),
    deleteInstance: (provider: string, instance: string) =>
      apiClient.delete(`${providerPath(provider)}/instances`, {
        ...rest,
        data: { instances: [instance] },
      }),
    models: async (signal?: AbortSignal, ownerTenantId?: string) => {
      const rows = await inventory(
        '/v1/models',
        tenantModelSchema,
        (row) => row.id,
        ownerTenantId ? { owner_tenant_id: ownerTenantId } : {},
        signal,
      )
      if (ownerTenantId && rows.some((row) => row.tenant_id !== ownerTenantId))
        invalid()
      return rows
    },
    addModel: async (
      provider: string,
      instance: string,
      input: InstanceModelInput,
    ) =>
      confirmedModel(
        await apiClient.post(
          `${instancePath(provider, instance)}/models`,
          {
            model_name: input.model_name,
            model_type: input.model_types,
            max_tokens: input.max_tokens,
            extra: {
              ...soMarkOptionsSchema.parse(input.extra ?? {}),
              is_tools: input.is_tools,
            },
          },
          rest,
        ),
        instance,
        input,
      ),
    editModel: async (
      provider: string,
      instance: string,
      id: string,
      input: InstanceModelInput,
    ) =>
      confirmedModel(
        await apiClient.patch(
          `${instancePath(provider, instance)}/models/${encodeURIComponent(input.model_name)}`,
          {
            model_id: modelIdSchema.parse(id),
            model_type: input.model_types,
            max_tokens: input.max_tokens,
            extra: {
              ...soMarkOptionsSchema.parse(input.extra ?? {}),
              is_tools: input.is_tools,
            },
          },
          rest,
        ),
        instance,
        input,
        id,
      ),
    setModelStatus: (
      provider: string,
      instance: string,
      name: string,
      id: string,
      active: boolean,
    ) =>
      apiClient.patch(
        `${instancePath(provider, instance)}/models/${encodeURIComponent(name)}`,
        { model_id: id, status: active ? 'active' : 'inactive' },
        rest,
      ),
    deleteModel: (
      provider: string,
      instance: string,
      name: string | string[],
    ) =>
      apiClient.delete(`${instancePath(provider, instance)}/models`, {
        ...rest,
        data: { model_name: Array.isArray(name) ? name : [name] },
      }),
    ...createDefaultModelsAPI(rest),
  }
}

export const modelProvidersAPI = createModelProvidersAPI()
