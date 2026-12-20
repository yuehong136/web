import { APIError } from '@/api/client-types'

// Only local copy is safe to render. URLs and upstream messages may carry secrets.
const connectionErrors = {
  MCP_DUPLICATE_NAME: 'mcp.errors.duplicateName',
  MCP_INVALID_URL: 'mcp.errors.invalidUrl',
  MCP_DNS_FAILED: 'mcp.errors.dns',
  MCP_NON_PUBLIC: 'mcp.errors.nonPublic',
  MCP_FAKE_IP: 'mcp.errors.fakeIp',
  MCP_POLICY_DENIED: 'mcp.errors.policy',
  MCP_PROXY_FAILED: 'mcp.errors.proxy',
  MCP_UNAUTHORIZED: 'mcp.errors.unauthorized',
  MCP_FORBIDDEN: 'mcp.errors.forbidden',
  MCP_ENDPOINT_GONE: 'mcp.errors.gone',
  MCP_PRECONDITION_FAILED: 'mcp.errors.precondition',
  MCP_TIMEOUT: 'mcp.errors.timeout',
  MCP_CONNECTION_FAILED: 'mcp.errors.connection',
} as const

export function mcpFailureKey(code: unknown) {
  if (typeof code === 'string' && Object.hasOwn(connectionErrors, code))
    return connectionErrors[code as keyof typeof connectionErrors]
  return undefined
}

export function mcpConnectionErrorKey(error: unknown) {
  return error instanceof APIError ? mcpFailureKey(error.code) : undefined
}
