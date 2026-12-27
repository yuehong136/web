/**
 * Admin 管理员 API
 * 对应后端独立 admin_server（默认 port 8130），路由前缀 /api/v1/admin
 *
 * 认证：独立的 Admin JWT，存储于 localStorage['admin_token']
 * 密码传输：RSA(PKCS1_v1_5(base64(password)))，与 admin_client.py 保持一致
 */

import type {
  SandboxConfig,
  SandboxProvider,
  SandboxSchema,
  SandboxTestResult,
  SandboxValue,
} from '@/pages/settings/admin/sandbox/types'
import { API_BASE_URL, API_VERSION } from '@/constants'
import { encryptPassword } from '@/utils/crypt'
import type {
  AdminUser,
  CreateUserParams,
  AdminLoginResponse,
} from '@/pages/settings/admin/types'

// ─── Admin API Base URL ───────────────────────────────────────────────────────
// 从主 API URL 派生 admin URL（替换端口为 8130），可通过 VITE_ADMIN_API_BASE_URL 覆盖

const ADMIN_API_BASE_URL = (() => {
  // 开发环境优先走 Vite 代理，避免跨域导致 Authorization 响应头不可读
  if (import.meta.env?.DEV) return '/admin-api'

  const override = import.meta.env?.VITE_ADMIN_API_BASE_URL
  if (override) return `${override.replace(/\/$/, '')}/api/${API_VERSION}/admin`
  // 从主 API URL 替换端口
  try {
    const url = new URL(API_BASE_URL)
    url.port = '8130'
    return `${url.toString().replace(/\/$/, '')}/api/${API_VERSION}/admin`
  } catch {
    return `http://localhost:8130/api/${API_VERSION}/admin`
  }
})()

const ADMIN_TOKEN_KEY = 'admin_auth_token'

function normalizeAdminToken(rawToken?: string | null): string | null {
  if (!rawToken) return null
  const token = rawToken.trim()
  if (!token) return null
  return token.toLowerCase().startsWith('bearer ')
    ? token.slice(7).trim()
    : token
}

function isJwtToken(token?: string | null): boolean {
  if (!token) return false
  // JWT 典型格式：header.payload.signature
  return token.split('.').length === 3
}

// ─── Admin HTTP Client ────────────────────────────────────────────────────────

interface AdminRequestConfig {
  method?: string
  body?: string
  skipAuth?: boolean
}

async function adminRequest<T>(
  endpoint: string,
  config: AdminRequestConfig = {},
): Promise<T> {
  const url = `${ADMIN_API_BASE_URL}${endpoint}`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }

  if (!config.skipAuth) {
    const token = normalizeAdminToken(localStorage.getItem(ADMIN_TOKEN_KEY))
    if (token) headers['Authorization'] = `Bearer ${token}`
  }

  let res: Response
  try {
    res = await fetch(url, {
      method: config.method || 'GET',
      headers,
      body: config.body,
    })
  } catch {
    throw new Error(
      '无法连接管理员服务，请确认 admin_server (端口 8130) 已启动',
    )
  }

  let data: any
  try {
    data = await res.json()
  } catch {
    throw new Error(`管理员服务响应异常 (HTTP ${res.status})`)
  }

  // 适配后端 APIResponse: { code/retcode, message/retmsg, data }
  const code = data.retcode ?? data.code ?? 0
  if (code !== 0 || !res.ok) {
    throw new Error(data.retmsg || data.message || `HTTP ${res.status}`)
  }

  return data.data as T
}

// ─── Admin Auth ───────────────────────────────────────────────────────────────

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY)
}

export function setAdminToken(token: string | null): void {
  const normalizedToken = normalizeAdminToken(token)
  if (normalizedToken) {
    localStorage.setItem(ADMIN_TOKEN_KEY, normalizedToken)
  } else {
    localStorage.removeItem(ADMIN_TOKEN_KEY)
  }
}

// ─── Admin API ────────────────────────────────────────────────────────────────

export const adminAPI = {
  /** 管理员登录，获取 JWT token */
  login: async (
    email: string,
    password: string,
  ): Promise<AdminLoginResponse> => {
    const encryptedPassword = await encryptPassword(password)
    let res: Response
    try {
      res = await fetch(`${ADMIN_API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: encryptedPassword }),
      })
    } catch {
      throw new Error(
        '无法连接管理员服务，请确认 admin_server (端口 8130) 已启动',
      )
    }
    let data: any
    try {
      data = await res.json()
    } catch {
      throw new Error(
        `管理员服务响应异常 (HTTP ${res.status})，请确认 admin_server 已启动`,
      )
    }
    const code = data.retcode ?? data.code ?? 0
    if (code !== 0 || !res.ok) {
      throw new Error(
        data.retmsg || data.message || '登录失败，请检查管理员凭据',
      )
    }
    // 兼容后端返回:
    // 1) 响应头 Authorization
    // 2) 响应体 auth/token（部分实现会放在 body）
    // 注意：data.access_token 通常是用户访问标识，不是 admin JWT，不能用于 /admin/* 鉴权
    const headerToken = normalizeAdminToken(
      res.headers.get('Authorization') || res.headers.get('authorization'),
    )

    const bodyToken = normalizeAdminToken(
      data?.data?.token || data?.data?.auth || data?.token || data?.auth,
    )

    const maybeAccessToken = normalizeAdminToken(
      data?.data?.access_token || data?.access_token,
    )

    const tokenCandidates = [headerToken, bodyToken, maybeAccessToken].filter(
      Boolean,
    ) as string[]
    const token =
      tokenCandidates.find((candidate) => isJwtToken(candidate)) || null

    if (!token) {
      throw new Error(
        '登录失败：未收到有效 JWT（请后端返回 auth/token，或暴露 Authorization 响应头）',
      )
    }
    return { token }
  },

  /** 管理员登出 */
  logout: async (): Promise<void> => {
    // Capture the old credential before clearing it. A late response must
    // never clear a different session created while this request is pending.
    const request = adminRequest<void>('/logout', { method: 'POST' })
    setAdminToken(null)
    await request
  },

  /** 验证当前 admin token 是否有效 */
  verify: (): Promise<null> => adminRequest<null>('/verify'),

  /** 获取所有用户列表 */
  listUsers: (): Promise<AdminUser[]> => adminRequest<AdminUser[]>('/users'),

  /** 创建新用户 */
  createUser: (data: CreateUserParams): Promise<Record<string, unknown>> =>
    adminRequest<Record<string, unknown>>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /** 删除用户 (by username/email) */
  deleteUser: (username: string): Promise<null> =>
    adminRequest<null>(`/users/${encodeURIComponent(username)}`, {
      method: 'DELETE',
    }),

  /** 修改用户密码 */
  updateUserPassword: (username: string, newPassword: string): Promise<null> =>
    adminRequest<null>(`/users/${encodeURIComponent(username)}/password`, {
      method: 'PUT',
      body: JSON.stringify({ new_password: newPassword }),
    }),

  /** 切换用户激活状态 */
  updateUserActivate: (username: string, activate: boolean): Promise<null> =>
    adminRequest<null>(`/users/${encodeURIComponent(username)}/activate`, {
      method: 'PUT',
      body: JSON.stringify({ activate_status: activate ? 'on' : 'off' }),
    }),

  /** 授予管理员权限 */
  grantAdmin: (username: string): Promise<null> =>
    adminRequest<null>(`/users/${encodeURIComponent(username)}/admin`, {
      method: 'PUT',
    }),

  /** 撤销管理员权限 */
  revokeAdmin: (username: string): Promise<null> =>
    adminRequest<null>(`/users/${encodeURIComponent(username)}/admin`, {
      method: 'DELETE',
    }),
  listSandboxProviders: (): Promise<SandboxProvider[]> =>
    adminRequest('/sandbox/providers'),
  getSandboxSchema: (provider: string): Promise<SandboxSchema> =>
    adminRequest(`/sandbox/providers/${encodeURIComponent(provider)}/schema`),
  getSandboxConfig: (provider?: string): Promise<SandboxConfig> =>
    adminRequest(
      `/sandbox/config${provider ? `?provider_type=${encodeURIComponent(provider)}` : ''}`,
    ),
  saveSandboxConfig: (
    provider: string,
    config: Record<string, SandboxValue>,
    setActive: boolean,
  ): Promise<SandboxConfig> =>
    adminRequest('/sandbox/config', {
      method: 'POST',
      body: JSON.stringify({
        provider_type: provider,
        config,
        set_active: setActive,
      }),
    }),
  testSandboxConnection: (
    provider: string,
    config: Record<string, SandboxValue>,
  ): Promise<SandboxTestResult> =>
    adminRequest('/sandbox/test', {
      method: 'POST',
      body: JSON.stringify({ provider_type: provider, config }),
    }),

  /** Feishu web sign-in as configured; the App Secret is never returned. */
  getFeishuLogin: (): Promise<AdminFeishuLogin> =>
    adminRequest('/auth/feishu'),
  /** Partial update; fields the deployment config sets are refused. */
  updateFeishuLogin: (update: AdminFeishuLoginUpdate): Promise<AdminFeishuLogin> =>
    adminRequest('/auth/feishu', {
      method: 'PUT',
      body: JSON.stringify(update),
    }),
  listRegistrationRequests: (query: {
    state?: RegistrationRequestState
    page?: number
    pageSize?: number
  }): Promise<{ total: number; items: RegistrationRequest[] }> => {
    const params = new URLSearchParams({
      state: query.state ?? 'pending',
      page: String(query.page ?? 1),
      page_size: String(query.pageSize ?? 20),
    })
    return adminRequest(`/auth/registration-requests?${params.toString()}`)
  },
  /** Creates the account; fails with `already_decided` or `identity_in_use`. */
  approveRegistrationRequest: (id: string): Promise<RegistrationRequest> =>
    adminRequest(
      `/auth/registration-requests/${encodeURIComponent(id)}/approve`,
      { method: 'POST' },
    ),
  rejectRegistrationRequest: (id: string): Promise<RegistrationRequest> =>
    adminRequest(
      `/auth/registration-requests/${encodeURIComponent(id)}/reject`,
      { method: 'POST' },
    ),
  /** Feishu enterprise connections and whether each can take over web sign-in. */
  listEnterpriseConnections: (): Promise<EnterpriseConnection[]> =>
    adminRequest('/auth/feishu/enterprise-connections'),
  /** Fails with `other_app` or `not_found`; turning off always works. */
  setEnterpriseWebLogin: (
    id: string,
    enabled: boolean,
  ): Promise<EnterpriseConnection> =>
    adminRequest(
      `/auth/feishu/enterprise-connections/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ web_login_enabled: enabled }),
      },
    ),
}

export type FeishuLoginField =
  | 'enabled'
  | 'app_id'
  | 'app_secret'
  | 'domain'
  | 'redirect_uri'
  | 'registration'
  | 'allowed_tenant_keys'

export interface AdminFeishuLogin {
  enabled: boolean
  app_id: string
  app_secret_set: boolean
  /** A stored secret the current key ring cannot decrypt. */
  app_secret_unreadable: boolean
  domain: 'feishu' | 'lark'
  redirect_uri: string
  registration: 'closed' | 'approval' | 'open'
  allowed_tenant_keys: string[]
  token_endpoint_version: 'v2' | 'v3'
  /** Fields the deployment config sets; read-only here. */
  locked: FeishuLoginField[]
  /** Enabled with everything sign-in needs. */
  ready: boolean
  /** A key to encrypt a secret saved here is configured. */
  secret_storage_available: boolean
}

export type AdminFeishuLoginUpdate = Partial<
  Pick<
    AdminFeishuLogin,
    | 'enabled'
    | 'app_id'
    | 'domain'
    | 'redirect_uri'
    | 'registration'
    | 'allowed_tenant_keys'
  >
> & {
  /** Write-only. */
  app_secret?: string
  clear_app_secret?: boolean
}

export type RegistrationRequestState = 'pending' | 'approved' | 'rejected'

export type EnterpriseConnectionHealth =
  | 'pending'
  | 'healthy'
  | 'degraded'
  | 'error'
  | 'disabled'

/** Why a connection cannot take over web sign-in (EIM-ADR-29 point 5). */
export type EnterpriseConnectionUnusable =
  | 'login_not_configured'
  | 'lark_login'
  | 'other_app'

/** One Feishu enterprise connection; never carries a tenant key or App ID. */
export interface EnterpriseConnection {
  id: string
  organisation: string | null
  channels: string[]
  health: EnterpriseConnectionHealth
  provisioning_mode: 'jit' | 'link_only' | 'preprovisioned' | null
  web_login_enabled: boolean
  unusable: EnterpriseConnectionUnusable | null
}

export interface RegistrationRequest {
  id: string
  provider: 'feishu' | 'lark'
  issuer: string
  subject: string
  tenant_key: string | null
  display_name: string | null
  avatar_url: string | null
  state: RegistrationRequestState
  requested_at: string | null
  decided_at: string | null
  decided_by: string | null
  user_id: string | null
}
