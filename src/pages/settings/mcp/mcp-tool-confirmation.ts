import type { MCPTool } from '@/types/mcp'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const secretField =
  /token|(?:api|access|private|signing|client)[-_ ]?key|password|passwd|passphrase|secret|credential|authorization|cookie|signature|session[-_ ]?id|^key$|^auth$|^pwd$|密钥|密码|令牌/i
const secretText =
  /\b(?:bearer|basic)\s+\S+|\bsk-[\w-]{8,}|\w+:\/\/[^\s/]+@|-----BEGIN [\w ]*PRIVATE KEY|(?:token|password|secret|authorization|cookie|api[-_ ]?key|[?&](?:sig|key))["']?\s*[:=]/i
const mask = '••••••'

/** Display only. Never send the masked copy to the server. */
function safeValue(
  value: unknown,
  name: string,
  schema?: unknown,
  depth = 0,
): unknown {
  const shape = isRecord(schema) ? schema : {}
  if (
    depth > 32 ||
    secretField.test(name) ||
    shape.writeOnly === true ||
    shape.format === 'password' ||
    (typeof value === 'string' && secretText.test(value))
  )
    return mask
  if (Array.isArray(value))
    return value.map((item) => safeValue(item, '', shape.items, depth + 1))
  if (!isRecord(value)) return value
  // A schema can itself contain credential defaults. Header lists may name
  // a sensitive field in one entry and carry its contents in another.
  const field = value.name ?? value.key
  if (
    value.writeOnly === true ||
    value.format === 'password' ||
    (typeof field === 'string' && secretField.test(field) && 'value' in value)
  )
    return mask
  const properties = isRecord(shape.properties) ? shape.properties : {}
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      safeValue(entry, key, properties[key], depth + 1),
    ]),
  )
}

export function toolPreview(
  args: Record<string, unknown>,
  schema?: MCPTool['inputSchema'],
) {
  const preview = safeValue(args, '', schema)
  const rows = Object.keys(args).map((name) => {
    const safe = isRecord(preview) ? preview[name] : mask
    return {
      name,
      text:
        typeof safe === 'string' && safe.trim()
          ? safe
          : JSON.stringify(safe, null, 2),
    }
  })
  return { rows, masked: rows.some((row) => row.text.includes(mask)) }
}

export function safeToolJson(value: unknown) {
  return JSON.stringify(safeValue(value, ''), null, 2)
}

export interface ToolReceipt {
  status: 'success' | 'failed' | 'unconfirmed'
  output?: string
}

// The REST endpoint may return legacy text for both success and errors.
// A response by itself does not prove the external action was completed.
export function toolReceipt(response: unknown, masked: boolean): ToolReceipt {
  if (isRecord(response) && response.isError === true)
    return { status: 'failed' }
  if (
    isRecord(response) &&
    response.isError === false &&
    Array.isArray(response.content)
  )
    return {
      status: 'success',
      output:
        !masked && response.content.length
          ? safeToolJson(response.content)
          : undefined,
    }
  if (
    typeof response === 'string' &&
    !masked &&
    // The last alternative is what the backend answers for a failure nobody wrote a message for.
    !/^(?:MCP server error:|Error calling tool |MCP connection failed|Timeout calling tool |Authentication required|Permission denied|Error:|An error occurred while running the tool)/i.test(
      response.trimStart(),
    )
  )
    return { status: 'unconfirmed', output: String(safeValue(response, '')) }
  return { status: 'unconfirmed' }
}
