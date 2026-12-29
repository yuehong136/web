/**
 * Web sign-in methods: the options the sign-in page renders, the Feishu
 * (Lark) OAuth flow and the signed-in user's own sign-in methods.
 *
 * Backend: MultiRAG `api/apps/restful_apis/web_login_api.py` (EIM-ADR-29).
 * Every business result is HTTP 200 with the answer in `data.outcome`; a
 * session, when one is issued, travels in the `Authorization` response
 * header exactly like password sign-in (see client-auth-contract.ts).
 */

import { apiClient } from './client'
import { API_BASE_URL } from '@/constants'
import { encryptPassword } from '@/utils/crypt'
import type { UserInfo } from '@/types/api'

const sdkBase = { baseURL: `${API_BASE_URL}/api` }
const anonymous = { ...sdkBase, skipAuth: true }

export type RegistrationMode = 'closed' | 'approval' | 'open'
export type FeishuDomain = 'feishu' | 'lark'

export interface LoginOptions {
  password: { enabled: boolean; registration: boolean }
  feishu: {
    enabled: boolean
    domain: FeishuDomain
    registration: RegistrationMode
  }
}

/** Every answer `complete`, `register` and `link` can give. */
export type FeishuOutcome =
  | 'signed_in'
  | 'linked'
  | 'account_not_found'
  | 'pending_approval'
  | 'registration_closed'
  | 'registration_rejected'
  | 'tenant_not_allowed'
  | 'not_in_app_scope'
  | 'access_denied'
  | 'expired'
  | 'account_disabled'
  | 'provider_account_unavailable'
  | 'identity_in_use'
  | 'already_linked'
  | 'invalid_credentials'
  | 'unavailable'
  | 'disabled'
  | 'misconfigured'
  // Through the organisation's enterprise connection (EIM-ADR-29 point 5).
  | 'link_required'
  | 'not_provisioned'
  | 'not_a_member'
  | 'directory_inactive'
  | 'identity_conflict'
  | 'enterprise_unavailable'

/** The Feishu profile behind an answer; display only. */
export interface FeishuProfile {
  name: string | null
  avatar_url: string | null
  tenant_key: string | null
}

export interface FeishuResult {
  outcome: FeishuOutcome
  ticket?: string
  registration?: RegistrationMode
  profile?: FeishuProfile
  user?: UserInfo
  account_created?: boolean
  attempts_left?: number
}

/** A result plus the session JWT when the backend issued one. */
export interface FeishuSessionResult {
  result: FeishuResult
  session: string | null
}

export interface FeishuFlowStart {
  authorize_url: string
  flow_secret: string
  expires_in: number
}

/**
 * An in-client flow (`{in_client: true}`): no authorize page, the page asks
 * the Feishu client for the code with this state and app.
 */
export interface FeishuInClientStart {
  state: string
  app_id: string
  flow_secret: string
  expires_in: number
}

/** `start` either opens a flow or says why it cannot. */
export type FeishuStartAnswer =
  | { kind: 'flow'; flow: FeishuFlowStart }
  | { kind: 'in-client'; flow: FeishuInClientStart }
  | { kind: 'blocked'; outcome: FeishuOutcome }

export interface FeishuStartRequest {
  /** Start for `tt.requestAccess` inside the Feishu client. */
  inClient?: boolean
}

export interface FeishuCallback {
  state: string
  flow_secret: string
  code?: string
  error?: string
}

export interface LoginIdentity {
  id: string
  provider: FeishuDomain
  issuer: string
  display_name: string | null
  avatar_url: string | null
  tenant_key: string | null
  linked_at: number | null
  last_login_at: string | null
  /** The organisation's enterprise connection keeps it; it cannot be unlinked. */
  managed: boolean
}

export interface LoginIdentities {
  /** The account can sign in with email and password. */
  password: boolean
  /** Feishu sign-in is enabled, so a link can be started. */
  feishu_available: boolean
  identities: LoginIdentity[]
}

interface Envelope {
  data: FeishuResult
  auth?: string
}

const toSession = (envelope: Envelope): FeishuSessionResult => ({
  result: envelope.data,
  session: envelope.auth ?? null,
})

const toStart = (
  data: FeishuFlowStart | FeishuInClientStart | { outcome: FeishuOutcome },
): FeishuStartAnswer =>
  'authorize_url' in data
    ? { kind: 'flow', flow: data }
    : 'app_id' in data
      ? { kind: 'in-client', flow: data }
      : { kind: 'blocked', outcome: data.outcome }

/** Without `in_client` the body stays what it was, so nothing changes. */
const startBody = (request: FeishuStartRequest) =>
  request.inClient ? { in_client: true } : undefined

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The sign-in page reads these before anyone is signed in, so an answer of
 * another shape (a proxy's own page, an empty list) must not reach it: it
 * fails the query, and the page offers the password as it does while the
 * options load.
 */
const toLoginOptions = (value: unknown): LoginOptions => {
  if (
    isRecord(value) &&
    isRecord(value.password) &&
    typeof value.password.enabled === 'boolean' &&
    typeof value.password.registration === 'boolean' &&
    isRecord(value.feishu) &&
    typeof value.feishu.enabled === 'boolean'
  )
    return value as unknown as LoginOptions
  throw new Error('The sign-in options answer has an unexpected shape.')
}

export const webLoginAPI = {
  /** Which sign-in methods the page offers; never carries credentials. */
  getOptions: async (): Promise<LoginOptions> =>
    toLoginOptions(
      await apiClient.get<unknown>('/auth/login-options', anonymous),
    ),

  startFeishu: async (
    request: FeishuStartRequest = {},
  ): Promise<FeishuStartAnswer> =>
    toStart(
      await apiClient.post(
        '/auth/feishu/start',
        startBody(request) ?? {},
        anonymous,
      ),
    ),

  completeFeishu: async (
    callback: FeishuCallback,
  ): Promise<FeishuSessionResult> =>
    toSession(
      await apiClient.post('/auth/feishu/complete', callback, anonymous),
    ),

  /** Create the account or file the request, as the registration mode says. */
  registerFeishu: async (ticket: string): Promise<FeishuSessionResult> =>
    toSession(
      await apiClient.post('/auth/feishu/register', { ticket }, anonymous),
    ),

  /** Prove ownership of an existing password account and sign in. */
  linkFeishu: async (data: {
    ticket: string
    email: string
    password: string
  }): Promise<FeishuSessionResult> =>
    toSession(
      await apiClient.post(
        '/auth/feishu/link',
        {
          ticket: data.ticket,
          email: data.email,
          password: await encryptPassword(data.password),
        },
        anonymous,
      ),
    ),

  getIdentities: (): Promise<LoginIdentities> =>
    apiClient.get('/users/me/login-identities', sdkBase),

  /** Start linking Feishu to the signed-in account (settings page). */
  startFeishuLink: async (
    request: FeishuStartRequest = {},
  ): Promise<FeishuStartAnswer> =>
    toStart(
      await apiClient.post(
        '/users/me/login-identities/feishu/start',
        startBody(request),
        sdkBase,
      ),
    ),

  /** Finish linking; the current session stays, none is issued. */
  completeFeishuLink: (callback: FeishuCallback): Promise<FeishuResult> =>
    apiClient.post(
      '/users/me/login-identities/feishu/complete',
      callback,
      sdkBase,
    ),

  unlinkIdentity: (id: string): Promise<{ outcome: 'unlinked' }> =>
    apiClient.delete(
      `/users/me/login-identities/${encodeURIComponent(id)}`,
      sdkBase,
    ),
}
