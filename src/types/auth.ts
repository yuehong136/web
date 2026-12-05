export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  email: string
  nickname: string
  password: string
}

export interface OAuthLoginRequest {
  code: string
  state?: string
  redirect_uri?: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token?: string
  user: UserInfo
}

export interface UserInfo {
  id: string
  is_superuser?: boolean | null
  email: string
  username: string
  nickname?: string
  avatar?: string
  tenant_id: string
  is_active: boolean
  created_at: string
  updated_at: string
  roles?: string[]
  permissions?: string[]
}

export interface TenantInfo {
  id: string
  name: string
  description?: string
  logo?: string
  domain?: string
  settings: Record<string, any>
  created_at: string
  updated_at: string
  is_active: boolean
}

export interface LoginChannel {
  name: string
  type: 'oauth' | 'email' | 'phone'
  enabled: boolean
  config: Record<string, any>
}

// 用户档案信息 - 匹配后端 GET /api/v1/users/me 接口响应
export interface UserProfile {
  id: string
  access_token: string
  avatar?: string | null
  email: string
  is_active: boolean
  is_anonymous: boolean
  language: string
  nickname: string
  password: string
  status: string
  timezone: string
  last_login_time?: string | null
  is_superuser: boolean
}

// 用户档案更新请求
export interface UpdateUserProfileRequest {
  nickname?: string
  avatar?: string | null
  language?: string
  timezone?: string
}
