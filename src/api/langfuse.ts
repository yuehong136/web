import { z } from 'zod'
import { API_BASE_URL } from '@/constants'
import type { LangfuseKeysRequest } from '@/types'
import { apiClient, APIError } from './client'

const path = '/v1/langfuse/api-key'
const host = z
  .string()
  .trim()
  .refine((raw) => {
    try {
      const url = new URL(raw)
      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash
      )
    } catch {
      return false
    }
  })
const text = z.string().trim().min(1)
const credentials = z.object({ host, public_key: text, secret_key: text })
const saved = z.object({ host, tenant_id: text })
const project = saved.extend({ project_id: text, project_name: text })

function read<T>(schema: z.ZodType<T>, response: unknown): T {
  const result = z
    .object({ retcode: z.literal(0), data: schema })
    .safeParse(response)
  if (!result.success)
    throw new APIError(
      502,
      'INVALID_LANGFUSE_RESPONSE',
      'Invalid Langfuse response',
    )
  return result.data.data
}

// The query cache must never retain credentials or upstream error payloads.
async function safe<T>(run: () => Promise<T>) {
  try {
    return await run()
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new APIError(
      error instanceof APIError ? error.status : 502,
      'LANGFUSE_FAILED',
      'Langfuse request failed',
    )
  }
}

export function createLangfuseAPI(origin = API_BASE_URL) {
  const config = {
    baseURL: origin + '/api',
    withEnvelope: true,
    cache: 'no-store' as const,
  }
  return {
    get: (signal?: AbortSignal) =>
      safe(async () => {
        try {
          const result = read(
            project,
            await apiClient.get(path, { ...config, signal }),
          )
          return { status: 'connected' as const, ...result }
        } catch (error) {
          if (error instanceof APIError && error.status === 200) {
            const configured = z
              .object({ configured: z.boolean() })
              .safeParse(error.details)
            if (configured.success) {
              if (error.code === '102' && !configured.data.configured)
                return { status: 'empty' as const }
              if (configured.data.configured && error.code === '102')
                return { status: 'invalid' as const }
              if (configured.data.configured && error.code === '500')
                return { status: 'unreachable' as const }
            }
          }
          throw error
        }
      }),
    save: (input: Required<LangfuseKeysRequest>, replace: boolean) =>
      safe(async () => {
        const values = credentials.parse(input)
        const response = replace
          ? await apiClient.put(path, values, config)
          : await apiClient.post(path, values, config)
        return read(saved, response)
      }),
    remove: () =>
      safe(async () =>
        read(z.literal(true), await apiClient.delete(path, config)),
      ),
  }
}

export const langfuseAPI = createLangfuseAPI()
