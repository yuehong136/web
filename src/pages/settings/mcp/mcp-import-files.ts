import { z } from 'zod'
import { MCP_SERVER_TYPES, type ImportMCPServerRequest } from '@/types/mcp'

type Servers = ImportMCPServerRequest['mcpServers']
type FileSource = Pick<File, 'type' | 'name' | 'text'>

export type MCPFileSelection =
  | { state: 'reading' }
  | {
      state: 'error'
      reason: 'noJson' | 'readFailed' | 'invalidConfig'
      file?: string
    }
  | {
      state: 'ready'
      servers: Servers
      files: number
      skipped: number
      replaced: number
    }

const serverConfig = z.looseObject({
  name: z.string().optional(),
  type: z.enum(MCP_SERVER_TYPES),
  url: z.url({ protocol: /^https?$/ }),
  authorization_token: z.string().optional(),
  tool_configuration: z.record(z.string(), z.unknown()).optional(),
  variables: z.record(z.string(), z.unknown()).optional(),
  headers: z.record(z.string(), z.string()).optional(),
})

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// Other clients wrap the map in "mcpServers". Our download and clipboard
// export the map itself, where "mcpServers" can also be a server's name.
function serverMap(text: string) {
  const json: unknown = JSON.parse(text)
  if (!isObject(json)) return undefined
  const nested = json.mcpServers
  return isObject(nested) && typeof nested.url !== 'string' ? nested : json
}

export function pastedServers(text: string): Servers {
  const servers = serverMap(text)
  // Keep the existing paste contract. The server reports incomplete entries
  // individually, so a user can correct only the rejected draft.
  if (
    !servers ||
    !Object.keys(servers).length ||
    !Object.values(servers).every(isObject)
  )
    throw new TypeError('Invalid server map')
  return servers as Servers
}

export async function readMCPFiles(
  files: FileSource[],
  signal?: AbortSignal,
): Promise<MCPFileSelection> {
  const json = files.filter(
    (file) =>
      file.type.toLowerCase() === 'application/json' ||
      /\.json$/i.test(file.name),
  )
  if (!json.length) return { state: 'error', reason: 'noJson' }
  const merged = new Map<string, Servers[string]>()
  let replaced = 0
  for (const file of json) {
    signal?.throwIfAborted()
    let text: string
    try {
      text = await file.text()
    } catch {
      return { state: 'error', reason: 'readFailed', file: file.name }
    }
    signal?.throwIfAborted()
    try {
      const entries = Object.entries(serverMap(text) ?? {})
      if (!entries.length) throw new TypeError('Empty server map')
      for (const [name, config] of entries) {
        if (!name.trim()) throw new TypeError('Empty server name')
        const entry = serverConfig.parse(config)
        if (merged.has(name)) replaced++
        merged.set(name, entry)
      }
    } catch {
      // Never print parse errors. JSON error messages can include secrets.
      return { state: 'error', reason: 'invalidConfig', file: file.name }
    }
  }
  return {
    state: 'ready',
    files: json.length,
    skipped: files.length - json.length,
    replaced,
    servers: Object.fromEntries(merged),
  }
}

type Receipt = { server: string; success: boolean; error_code?: string }

// Go sorts map keys, Python returns insertion order. Only the submitted
// server name identifies a retry, even when success carries a new_name.
export function importFailures(servers: Servers, results: Receipt[]) {
  const names = Object.keys(servers)
  if (!Array.isArray(results) || results.length !== names.length)
    return undefined
  const byName = new Map<string, Receipt>()
  for (const result of results) {
    if (
      typeof result?.server !== 'string' ||
      typeof result.success !== 'boolean'
    )
      return undefined
    let name = result.server
    // A legacy success receipt can contain only its generated name.
    if (result.success && !Object.hasOwn(servers, name))
      name = name.replace(/_\d+$/, '')
    if (!Object.hasOwn(servers, name) || byName.has(name)) return undefined
    byName.set(name, result)
  }
  return names.flatMap((name) => {
    const result = byName.get(name)!
    return result.success ? [] : [{ name, code: result.error_code }]
  })
}
