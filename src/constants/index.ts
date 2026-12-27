// API 相关常量
export const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8000'
export const API_VERSION = 'v1'

// 路由常量
export const ROUTES = {
  HOME: '/home',
  LOGIN: '/auth/login',
  REGISTER: '/auth/register',
  /** Must equal the redirect URI registered with Feishu (see the backend config). */
  FEISHU_CALLBACK: '/auth/feishu/callback',
  KNOWLEDGE: '/knowledge',
  SKILLS: '/skills',
  MEMORY: '/memory',
  EXPLORE: '/explore',
  SEARCH: '/search',
  SEARCH_SHARE: '/search/share',
  TOOLS: '/tools',
  AUTO_FILL: '/tools/auto-fill',
  AGENTS: '/agents',
  AGENT_COMPILATION: '/agents/compilation/:groupId?',
  AGENT_LOGS: '/agents/log',
  AGENT_LOG_REDIRECT: '/agent/:id/log',
  AGENT_TEMPLATES: '/agent-templates',
  AGENT_EXPLORE: '/agent/:id/explore',
  AGENT_RUNS: '/agent/:id/runs/:runId?',
  AGENT_SHARE: '/agent/share',
  CHAT_WIDGET: '/chats/widget',
  DATAFLOW_RESULT: '/dataflow-result',
  MCP_SERVERS: '/mcp-servers',
  CREATIVE: '/creative',
  SCREENING: '/creative/screen',
  IMAGES: '/images',
  VIDEOS: '/videos',
  STUDIO: '/studio',
  STUDIO_CREATE_APP: '/studio/create-app',
  SYSTEM: '/system',
  SETTINGS: '/settings',
  SETTINGS_PROFILE: '/settings/profile',
  SETTINGS_LOGIN_METHODS: '/settings/login-methods',
  SETTINGS_MODEL_PROVIDERS: '/settings/model-providers',
} as const

// 存储键名
export const STORAGE_KEYS = {
  AUTH_TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
  USER_INFO: 'user_info',
} as const
