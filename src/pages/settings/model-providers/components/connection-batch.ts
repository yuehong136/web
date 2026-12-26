import type {
  InstanceInput,
  InstanceUpdate,
  InstanceModelInput,
  ModelDiscoveryPage,
  ModelInstance,
} from '@/api/llm-provider-types'
import type { modelProvidersAPI } from '@/api/llm-providers'
import type { ProviderDraft } from './provider-form-schema'

/** These values live only in the current provider workspace. Never put them in query keys or messages. */
export interface DiscoveredSelection {
  page?: ModelDiscoveryPage
  customModels: Map<string, InstanceModelInput>
  discoveredNames: Set<string>
  edits: Map<string, InstanceModelInput>
}
export type NewConnection = {
  kind: 'create'
  id: string
  input: InstanceInput
  manual?: ProviderDraft
  discovery?: DiscoveredSelection
}
export type EditedConnection = {
  kind: 'update'
  id: string
  original: ModelInstance
  changes: InstanceUpdate
}
export type PendingConnection = NewConnection | EditedConnection
export type BatchError = {
  id: string
  reason: 'invalidName' | 'nameTaken' | 'invalidConfig' | 'stale' | 'failed'
}

export function instanceName(entry: PendingConnection) {
  return entry.kind === 'create'
    ? entry.input.instance_name
    : (entry.changes.instance_name ?? entry.original.instance_name)
}

export function invalidInstanceName(name: string) {
  return (
    !name ||
    [...name].length > 128 ||
    name === '.' ||
    name === '..' ||
    /[@/\p{C}\p{Zl}\p{Zp}]/u.test(name) ||
    /\p{Zs}/u.test(name.replaceAll(' ', ''))
  )
}

function invalidSettings(input: InstanceInput | InstanceUpdate) {
  if (input.api_key && input.api_key !== input.api_key.trim()) return true
  const url = input.base_url
  if ([...(input.region ?? '')].length > 128) return true
  if (!url) return false
  if (
    [...url].length > 2048 ||
    url !== url.trim() ||
    !/^https?:\/\//i.test(url) ||
    /\p{Cc}/u.test(url)
  )
    return true
  try {
    const parsed = new URL(url)
    return !!(parsed.username || parsed.password || parsed.hash)
  } catch {
    return true
  }
}

export function renamePending(
  entry: PendingConnection,
  name: string,
): PendingConnection {
  if (entry.kind === 'create')
    return { ...entry, input: { ...entry.input, instance_name: name } }
  const changes = { ...entry.changes }
  if (name === entry.original.instance_name) delete changes.instance_name
  else changes.instance_name = name
  return { ...entry, changes }
}

/** Validate in save order. The server resolves names and IDs in the same namespace. */
export function planConnections(
  drafts: PendingConnection[],
  inventory: ModelInstance[],
): { error: BatchError } | { steps: PendingConnection[] } {
  const live = new Map(inventory.map((row) => [row.id, row]))
  const names = new Set(inventory.map((row) => row.instance_name))
  const steps: PendingConnection[] = []
  for (const draft of drafts) {
    const { id } = draft
    const name = instanceName(draft).trim()
    const entry = renamePending(draft, name)
    const update = entry.kind === 'update'
    if (update && Object.keys(entry.changes).length === 0) continue
    if (invalidInstanceName(name))
      return { error: { id, reason: 'invalidName' } }
    if (update) {
      const row = live.get(id)
      const { original } = entry
      if (
        !row ||
        row.provider_name !== original.provider_name ||
        row.instance_name !== original.instance_name ||
        row.base_url !== original.base_url ||
        row.region !== original.region ||
        row.has_api_key !== original.has_api_key ||
        row.status !== original.status
      )
        return { error: { id, reason: 'stale' } }
    }
    if (
      (!update || entry.changes.instance_name !== undefined) &&
      (names.has(name) || (live.has(name) && (!update || name !== id)))
    )
      return { error: { id, reason: 'nameTaken' } }
    if (invalidSettings(update ? entry.changes : entry.input))
      return { error: { id, reason: 'invalidConfig' } }
    if (update) names.delete(entry.original.instance_name)
    names.add(name)
    steps.push(entry)
  }
  return { steps }
}

/** Consume each acknowledgement before the next write. A rejected step and the tail stay editable. */
export async function submitConnections(
  api: Pick<typeof modelProvidersAPI, 'createInstance' | 'updateInstance'>,
  provider: string,
  steps: PendingConnection[],
  current: () => boolean,
  committed: (id: string) => void,
  signal: AbortSignal,
): Promise<ModelInstance | undefined> {
  const guard = () => {
    if (!current() || signal.aborted)
      throw new DOMException('Request superseded', 'AbortError')
  }
  let lastCreated: ModelInstance | undefined
  for (const step of steps) {
    guard()
    if (step.kind === 'create')
      lastCreated = await api.createInstance(provider, step.input, signal)
    else await api.updateInstance(provider, step.id, step.changes)
    guard()
    committed(step.id)
  }
  return lastCreated
}
