import type { OAuthStartResponse } from '@/api/datasource'

const authEndpoints = [
  'https://accounts.google.com/o/oauth2/auth',
  'https://accounts.google.com/o/oauth2/v2/auth',
]
const tokenEndpoint = 'https://oauth2.googleapis.com/token'
export const googleCredentialLimit = 64 * 1024

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim()
}

export function parseGoogleCredentials(raw: unknown) {
  if (!nonEmpty(raw) || raw.length > googleCredentialLimit) return
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return
  }
  if (!isObject(data)) return
  if (data.web !== undefined) {
    const web = data.web
    if (
      !isObject(web) ||
      data.installed !== undefined ||
      data.refresh_token !== undefined ||
      !nonEmpty(web.client_id) ||
      !nonEmpty(web.client_secret) ||
      !nonEmpty(web.auth_uri) ||
      !authEndpoints.includes(web.auth_uri) ||
      web.token_uri !== tokenEndpoint
    )
      return
    return {
      type: 'client' as const,
      id: web.client_id,
      credentials: JSON.stringify({ web }),
    }
  }
  if (
    !nonEmpty(data.client_id) ||
    !nonEmpty(data.client_secret) ||
    !nonEmpty(data.refresh_token) ||
    (data.token != null && !nonEmpty(data.token)) ||
    (data.expiry != null &&
      (!nonEmpty(data.expiry) || !Number.isFinite(Date.parse(data.expiry))))
  )
    return
  // The connector reads both optional keys before allowing Google to refresh.
  return {
    type: 'tokens' as const,
    id: data.client_id,
    credentials: JSON.stringify({
      ...data,
      token: data.token ?? null,
      expiry: data.expiry ?? null,
    }),
  }
}

export function googleAuthorizationLink(
  flow: OAuthStartResponse,
  clientId: string,
) {
  const url = new URL(flow.authorization_url)
  const params = url.searchParams
  const matches = (key: string, expected: string) =>
    params.getAll(key).length === 1 && params.get(key) === expected
  if (
    !nonEmpty(flow.flow_id) ||
    !Number.isFinite(flow.expires_in) ||
    flow.expires_in <= 0 ||
    !authEndpoints.includes(url.origin + url.pathname) ||
    url.username ||
    url.password ||
    url.hash ||
    !matches('state', flow.flow_id) ||
    !matches('client_id', clientId) ||
    !matches('response_type', 'code') ||
    !matches('code_challenge_method', 'S256') ||
    !nonEmpty(params.get('code_challenge')) ||
    params.has('client_secret') ||
    params.has('code_verifier')
  )
    throw new Error('Invalid authorization response')
  return url.href
}
