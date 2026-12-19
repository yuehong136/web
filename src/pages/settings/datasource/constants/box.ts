import type { OAuthStartResponse } from '@/api/datasource'

export function boxAuthorizationLink(
  flow: OAuthStartResponse,
  clientId: string,
) {
  const url = new URL(flow.authorization_url)
  if (
    !flow.flow_id ||
    !Number.isFinite(flow.expires_in) ||
    flow.expires_in <= 0 ||
    url.origin !== 'https://account.box.com' ||
    url.pathname !== '/api/oauth2/authorize' ||
    url.username ||
    url.password ||
    url.hash ||
    url.searchParams.getAll('state').length !== 1 ||
    url.searchParams.get('state') !== flow.flow_id ||
    url.searchParams.getAll('client_id').length !== 1 ||
    url.searchParams.get('client_id') !== clientId ||
    url.searchParams.has('client_secret')
  )
    throw new Error('Invalid authorization response')
  return url.href
}

export function boxTokenJSON(
  raw: unknown,
  clientId?: string,
): string | undefined {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw
    const keys = ['client_id', 'client_secret', 'access_token', 'refresh_token']
    if (
      !keys.every(
        (key) => typeof data?.[key] === 'string' && data[key].trim(),
      ) ||
      (clientId && data.client_id !== clientId)
    )
      return
    return JSON.stringify(
      Object.fromEntries(keys.map((key) => [key, data[key]])),
    )
  } catch {
    // Only report validity, never include submitted credentials.
    return
  }
}
