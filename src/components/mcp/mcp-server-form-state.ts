import type { MCPServer } from '@/types/mcp'

export interface MCPFormEntry {
  key: string
  value: string
  // A blank password input means "keep". The credential itself stays in the
  // authorized server record, never in the text controls or their placeholders.
  savedToken?: boolean
  original?: unknown
}

export interface MCPConnectionDraft {
  headers: MCPFormEntry[]
  variables: MCPFormEntry[]
}

export function mcpOrigin(address: string) {
  try {
    const url = new URL(address)
    if (
      !/^https?:\/\//i.test(address) ||
      url.username ||
      url.password ||
      /[\\\s]/.test(address)
    )
      return null
    return url.origin
  } catch {
    return null
  }
}

export function mcpServerFormDefaults(server?: MCPServer | null) {
  const fields = {
    name: server?.name || '',
    server_type: server?.server_type || 'streamable-http',
    url: server?.url || '',
    description: server?.description || '',
  }
  const initial: MCPConnectionDraft = {
    variables: Object.entries<unknown>(server?.variables ?? {})
      .filter(([key]) => key !== 'tools')
      .map(([key, value]) => {
        if (key === 'authorization_token')
          return {
            key,
            value: '',
            savedToken: typeof value === 'string' && !!value,
          }
        return {
          key,
          value: typeof value === 'string' ? value : JSON.stringify(value),
          original: value,
        }
      }),
    headers: Object.entries(server?.headers ?? {}).map(([key, value]) => ({
      key,
      value,
    })),
  }
  return { fields, drafts: new Map([[mcpOrigin(fields.url), initial]]) }
}

function variableValue(
  entry: MCPFormEntry,
  server?: MCPServer | null,
): unknown {
  if (entry.key === 'authorization_token') {
    return entry.savedToken && !entry.value
      ? server?.variables?.authorization_token
      : entry.value
  }
  if ('original' in entry) return entry.original
  try {
    return JSON.parse(entry.value)
  } catch {
    return entry.value
  }
}

export function mcpConnectionPayload(
  draft: MCPConnectionDraft,
  server?: MCPServer | null,
) {
  return {
    headers: Object.fromEntries(
      draft.headers
        .filter(({ key }) => key.trim())
        .map(({ key, value }) => [key, value]),
    ),
    variables: Object.fromEntries(
      draft.variables
        .filter(({ key }) => key.trim())
        .map((entry) => [entry.key, variableValue(entry, server)]),
    ),
  }
}

export function removeMcpEntry(
  draft: MCPConnectionDraft,
  section: keyof MCPConnectionDraft,
  index: number,
) {
  const next = {
    ...draft,
    [section]: draft[section].filter((_, i) => i !== index),
  }
  if (
    section === 'variables' &&
    draft.variables[index].key === 'authorization_token' &&
    !next.variables.some((entry) => entry.key === 'authorization_token')
  ) {
    // A dangling reference may be sent literally by some transports.
    next.headers = next.headers.filter(
      (entry) => !entry.value.includes('${authorization_token}'),
    )
  }
  return next
}
