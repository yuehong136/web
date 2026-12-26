import { Navigate, type RouteObject } from 'react-router-dom'
import { routeMeta, type PageTitleKey } from '@/components/layout/route-meta'
import { lazyPage } from '@/lib/route-loading'
import { SearchRedirect } from '@/lib/route-redirects'
import { loadAppearancePage } from '@/pages/settings/appearance/appearance-route'
import { PageErrorFallback } from '@/pages/error'
import { API_KEYS_PATH, MCP_PATH } from '@/pages/settings/settings-routes'

/** The settings area: its layout and every settings page, each loaded lazily. */
export function settingsRoutes(): RouteObject {
  return {
    path: '/settings',
    handle: routeMeta('settings', 'settings'),
    ...lazyPage(
      () => import('@/pages/settings/SettingsLayout'),
      'SettingsLayout',
    ),
    children: [
      {
        // A settings page that fails recovers beside the menu.
        errorElement: <PageErrorFallback titled />,
        children: settingsPageRoutes(),
      },
    ],
  }
}

function settingsPageRoutes(): RouteObject[] {
  const page = (
    path: string,
    title: PageTitleKey,
    lazy: ReturnType<typeof lazyPage>,
  ): RouteObject => ({
    path,
    handle: routeMeta(undefined, title),
    ...lazy,
  })
  return [
    {
      index: true,
      ...lazyPage(
        () => import('@/pages/settings/SettingsLayout'),
        'SettingsIndexRedirect',
      ),
    },
    page(
      'datasource',
      'datasource',
      lazyPage(() => import('@/pages/settings/datasource'), 'default'),
    ),
    page(
      'datasource-detail',
      'datasourceDetail',
      lazyPage(() => import('@/pages/settings/datasource/detail'), 'default'),
    ),
    page(
      'profile',
      'profile',
      lazyPage(() => import('@/pages/settings/profile'), 'ProfilePage'),
    ),
    page(
      'login-methods',
      'loginMethods',
      lazyPage(
        () => import('@/pages/settings/login-methods'),
        'LoginMethodsPage',
      ),
    ),
    page(
      'team',
      'team',
      lazyPage(() => import('@/pages/team'), 'TeamPage'),
    ),
    page(
      'appearance',
      'appearance',
      lazyPage(loadAppearancePage, 'AppearancePage'),
    ),
    page(
      'model-providers',
      'modelProviders',
      lazyPage(
        () => import('@/pages/settings/model-providers'),
        'ModelProvidersPage',
        () =>
          import('@/pages/settings/model-providers/model-providers-route-data').then(
            (module) => module.modelProvidersData,
          ),
      ),
    ),
    page(
      'model-gateway',
      'modelGateway',
      lazyPage(
        () => import('@/pages/settings/model-gateway'),
        'ModelGatewayPage',
      ),
    ),
    page(
      'mcp',
      'mcp',
      lazyPage(() => import('@/pages/settings/mcp/mcp-page'), 'MCPPage'),
    ),
    { path: 'mcp-servers', element: <SearchRedirect to={MCP_PATH} /> },
    {
      path: 'mcp-tools',
      element: <SearchRedirect to={MCP_PATH} tab="tools" />,
    },
    {
      path: 'mcp-test',
      element: <SearchRedirect to={MCP_PATH} tab="test" />,
    },
    {
      path: 'mcp-batch',
      element: <SearchRedirect to={MCP_PATH} tab="batch" />,
    },
    page(
      'channels',
      'channels',
      lazyPage(() => import('@/pages/settings/channels'), 'ChannelsPage'),
    ),
    {
      path: 'api-keys',
      element: <Navigate to={API_KEYS_PATH} replace />,
    },
    {
      path: 'api',
      children: [
        {
          index: true,
          element: <Navigate to={API_KEYS_PATH} replace />,
        },
        page(
          'keys',
          'apiKeys',
          lazyPage(
            () => import('@/pages/settings/api-keys/api-keys-page'),
            'ApiKeysPage',
          ),
        ),
        page(
          'docs',
          'apiDocs',
          lazyPage(
            () => import('@/pages/settings/api-docs/api-docs-page'),
            'ApiDocsPage',
          ),
        ),
      ],
    },
    page(
      'system',
      'systemStatus',
      lazyPage(() => import('@/pages/system'), 'SystemPage'),
    ),
    page(
      'admin',
      'userManagement',
      lazyPage(() => import('@/pages/settings/admin'), 'AdminUsersPage'),
    ),
    page(
      'login-signup',
      'loginSignup',
      lazyPage(
        () => import('@/pages/settings/login-signup'),
        'LoginSignupPage',
      ),
    ),
    page(
      'sandbox',
      'sandbox',
      lazyPage(
        () => import('@/pages/settings/admin/sandbox/sandbox-page'),
        'SandboxPage',
      ),
    ),
  ]
}
