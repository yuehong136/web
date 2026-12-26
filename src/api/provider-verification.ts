import * as z from 'zod/mini'
import { APIError } from './client'
import {
  responseModelTypeSchema,
  type ConnectionCandidate,
} from './llm-provider-types'

const identity = {
  model_name: z.string().check(z.minLength(1)),
  model_type: responseModelTypeSchema,
}
const passed = { ...identity, verified: z.literal(true) }
const results = z.array(
  z.union([
    z.object(passed),
    z.object({
      ...identity,
      verified: z.literal(false),
      attempted: z.boolean(),
      reason: z.enum([
        'timeout',
        'network',
        'empty',
        'unavailable',
        'rejected',
        'failed',
      ]),
    }),
  ]),
)
export type ProbeResult = z.infer<typeof results>[number]

function selected(rows: ProbeResult[], candidate?: ConnectionCandidate) {
  const custom =
    candidate?.custom_models ??
    (candidate?.custom_model ? [candidate.custom_model] : [])
  const names = new Set([
    ...custom.map((row) => row.model_name),
    ...(candidate?.model_ids ?? []),
  ])
  if (!names.size) return rows.length === 1
  const types = new Map(custom.map((row) => [row.model_name, row.model_types]))
  return (
    names.size === rows.length &&
    rows.every(
      (row) =>
        names.delete(row.model_name) &&
        types.get(row.model_name)?.includes(row.model_type) !== false,
    )
  )
}

export function verifiedModel(
  response: unknown,
  candidate?: ConnectionCandidate,
) {
  const decoded = z
    .object({ ...passed, results: z.optional(results) })
    .safeParse(response)
  if (decoded.success) {
    const receipt = decoded.data
    const rows = receipt.results ?? [receipt]
    const first = rows.find((row) => row.verified)
    if (
      first?.model_name === receipt.model_name &&
      first.model_type === receipt.model_type &&
      selected(rows, candidate)
    )
      return receipt
  }
  throw new APIError(
    502,
    'INVALID_MODEL_VERIFICATION',
    'The verification receipt is incomplete or invalid',
  )
}

export function failedProbes(error: unknown, candidate: ConnectionCandidate) {
  if (!(error instanceof APIError) || error.status !== 400) return
  const parsed = z.object({ results }).safeParse(error.details)
  if (
    parsed.success &&
    parsed.data.results.every((row) => !row.verified) &&
    selected(parsed.data.results, candidate)
  ) {
    return parsed.data.results
  }
  return undefined
}

export function probeTimedOut(error: unknown) {
  return (
    error instanceof APIError &&
    (error.status === 408 ||
      error.status === 504 ||
      (error.status === 400 &&
        error.message === 'Provider connection verification timed out'))
  )
}
