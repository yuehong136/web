import {
  getLLMModelLabel,
  findLLMModel,
  parseLLMValue,
  type MyLLMProvider,
} from '@/stores/model'
import { modelIdSchema } from '@/api/llm-provider-types'

const readable = (value?: string) =>
  value &&
  !/^#?\d+$/.test(value.trim()) &&
  !modelIdSchema.safeParse(value.trim()).success
    ? value
    : undefined

/** Resolve identity only; disabled models still have a name and provider. */
export function resolveModelIdentity(
  providers: MyLLMProvider,
  reference?: string,
) {
  const row = findLLMModel(providers, reference)
  if (row) return { label: getLLMModelLabel(row.model), provider: row.provider }
  const parsed = parseLLMValue(reference)
  return {
    label: readable(parsed.modelName),
    provider: parsed.providerName ?? undefined,
  }
}

export interface ModelIdentitySnapshot {
  reference?: string
  label?: string
  provider?: string
}
export function resolveMessageModelIdentity(
  snapshot: ModelIdentitySnapshot,
  providers: MyLLMProvider,
) {
  const resolved = resolveModelIdentity(providers, snapshot.reference)
  return {
    label:
      (snapshot.label !== snapshot.reference
        ? readable(snapshot.label)
        : undefined) ?? resolved.label,
    provider: snapshot.provider ?? resolved.provider,
  }
}

/** Display metadata is stored with the turn, never used to choose a provider. */
export function modelIdentityPayload(snapshot?: ModelIdentitySnapshot) {
  return snapshot?.reference
    ? {
        model_identity: {
          reference: snapshot.reference,
          ...(snapshot.label ? { label: snapshot.label } : {}),
          ...(snapshot.provider ? { provider: snapshot.provider } : {}),
        },
      }
    : {}
}

function readModelIdentity(value: unknown): ModelIdentitySnapshot | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const record = value as Record<string, unknown>
  if (typeof record.reference !== 'string' || !record.reference.trim()) return
  return {
    reference: record.reference,
    ...(typeof record.label === 'string' ? { label: record.label } : {}),
    ...(typeof record.provider === 'string'
      ? { provider: record.provider }
      : {}),
  }
}

/** The completion API stores the submitted user's metadata; its reply shares the turn id. */
export function historyModelIdentities(
  messages: readonly { role?: string; id?: string; model_identity?: unknown }[],
): (ModelIdentitySnapshot | undefined)[] {
  let user: { id?: string; identity?: ModelIdentitySnapshot } | undefined
  return messages.map((message) => {
    const identity = readModelIdentity(message.model_identity)
    if (message.role === 'user') user = { id: message.id, identity }
    return (
      identity ??
      (message.role === 'assistant' && message.id && message.id === user?.id
        ? user.identity
        : undefined)
    )
  })
}
