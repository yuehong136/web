import {
  Activity,
  BookOpen,
  Database,
  Key,
  KeyRound,
  LogIn,
  MessageCircleMore,
  Palette,
  Plug,
  Server,
  Terminal,
  User,
  UserCog,
  Users,
  Waypoints,
  type LucideIcon,
} from 'lucide-react'
import type { PageTitleKey } from '@/components/layout/route-meta'
import { ROUTES } from '@/constants'
import { API_DOCS_PATH, API_KEYS_PATH, MCP_PATH } from './settings-routes'

/** Menu order. The labels are `settings.groups.*`. */
export const SETTINGS_GROUPS = [
  'account',
  'models',
  'integrations',
  'admin',
] as const

export interface SettingsPage {
  path: string
  /**
   * Under `layout.pageTitles`: those strings load with the frame, so the
   * command palette can name a settings page from anywhere. The page's route
   * uses the same key for the browser tab.
   */
  title: PageTitleKey
  icon: LucideIcon
  group: (typeof SETTINGS_GROUPS)[number]
  /**
   * What else people type to find the page. Both languages match whatever
   * the interface language is, so these are data and not translated copy.
   */
  keywords: string
  /** Asks for an administrator's own sign-in; the server decides. */
  admin?: boolean
}

/**
 * Every page of the settings area. The settings menu, the page titles and the
 * command palette read this list; the routes are in `settings-route-table`.
 */
export const settingsPages: readonly SettingsPage[] = [
  {
    path: ROUTES.SETTINGS_PROFILE,
    title: 'profile',
    icon: User,
    group: 'account',
    keywords:
      '账号 账户 昵称 头像 密码 时区 account nickname avatar password timezone',
  },
  {
    path: ROUTES.SETTINGS_LOGIN_METHODS,
    title: 'loginMethods',
    icon: KeyRound,
    group: 'account',
    keywords: '飞书 绑定 解绑 关联账号 feishu lark link unlink sso',
  },
  {
    path: '/settings/appearance',
    title: 'appearance',
    icon: Palette,
    group: 'account',
    keywords:
      '主题 深色 浅色 暗色 夜间 配色 颜色 密度 紧凑 字号 动效 语言 theme dark light color density compact font size motion language',
  },
  {
    path: '/settings/model-providers',
    title: 'modelProviders',
    icon: Server,
    group: 'models',
    keywords:
      '默认模型 供应商 大模型 密钥 向量 重排 default model llm api key openai embedding rerank',
  },
  {
    path: '/settings/model-gateway',
    title: 'modelGateway',
    icon: Waypoints,
    group: 'models',
    keywords:
      '网关 密钥 额度 限额 用量 日志 计费 代理 gateway api key quota limit usage logs cost claude code cursor',
  },
  {
    path: MCP_PATH,
    title: 'mcp',
    icon: Plug,
    group: 'integrations',
    keywords: '连接器 服务器 工具 插件 mcp server connector tool plugin',
  },
  {
    path: '/settings/datasource',
    title: 'datasource',
    icon: Database,
    group: 'integrations',
    keywords:
      '同步 导入 数据库 网盘 知识来源 sync import database confluence notion github jira slack google drive s3',
  },
  {
    path: '/settings/channels',
    title: 'channels',
    icon: MessageCircleMore,
    group: 'integrations',
    keywords:
      '机器人 飞书 钉钉 企业微信 bot chatbot feishu lark dingtalk wecom wechat',
  },
  {
    path: API_KEYS_PATH,
    title: 'apiKeys',
    icon: Key,
    group: 'integrations',
    keywords: '密钥 令牌 接口 api key token secret',
  },
  {
    path: API_DOCS_PATH,
    title: 'apiDocs',
    icon: BookOpen,
    group: 'integrations',
    keywords:
      '接口 文档 调用 示例 开发 api reference docs openapi swagger curl python node',
  },
  {
    path: '/settings/team',
    title: 'team',
    icon: Users,
    group: 'admin',
    keywords: '成员 邀请 协作 角色 member invite role workspace',
  },
  {
    path: '/settings/admin',
    title: 'userManagement',
    icon: UserCog,
    group: 'admin',
    keywords:
      '用户 账号 停用 重置密码 管理员 user account disable reset password administrator',
    admin: true,
  },
  {
    path: '/settings/login-signup',
    title: 'loginSignup',
    icon: LogIn,
    group: 'admin',
    keywords:
      '注册 单点登录 审批 飞书登录 registration sso oauth approval feishu',
    admin: true,
  },
  {
    path: '/settings/sandbox',
    title: 'sandbox',
    icon: Terminal,
    group: 'admin',
    keywords: '沙箱 代码 执行 sandbox code execution python runtime',
    admin: true,
  },
  {
    path: '/settings/system',
    title: 'systemStatus',
    icon: Activity,
    group: 'admin',
    keywords:
      '健康 服务 数据库 版本 任务 health service status database redis storage version',
  },
]
