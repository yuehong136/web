import {
  createBrowserRouter,
  matchRoutes,
  Navigate,
  redirectDocument,
  type LoaderFunction,
  type RouteObject,
} from 'react-router-dom'
import { RouteDocument } from '@/components/layout/route-document'
import {
  NavigationProgress,
  PagePending,
} from '@/components/layout/route-pending'
import { RoutePreloader } from '@/components/layout/route-preloader'
import { routeMeta, type PageTitleKey } from '@/components/layout/route-meta'
import { ROUTES } from '@/constants'
import { useAuthStore } from '@/stores/auth'
import { ErrorFallback, NotFoundPage, PageErrorFallback } from '@/pages/error'
import { skillRoutes } from '@/pages/skills/skill-routes'
import {
  RouteLocaleBoundary,
  ShellLocaleBoundary,
} from '@/locales/locale-boundary'
import { loadAppearancePage } from '@/pages/settings/appearance/appearance-route'
import { API_KEYS_PATH, MCP_PATH } from '@/pages/settings/settings-routes'
import { memoryRoutes } from '@/pages/memory/memory-routes'
import {
  localeMiddleware,
  registerRoutes,
  requestRouteData,
  routeLoader,
} from './route-data'
import { lazyPage } from './route-loading'
import {
  AgentLogRedirect,
  MCPChatRedirect,
  PromptEditorRedirect,
  SearchRedirect,
} from './route-redirects'

// ---------------------------------------------------------------------------
// Route configuration
// ---------------------------------------------------------------------------
const authRoutes: RouteObject[] = [
  {
    path: ROUTES.LOGIN,
    handle: routeMeta(undefined, 'login'),
    ...lazyPage(() => import('@/pages/auth/LoginPage'), 'LoginPage'),
  },
  {
    path: ROUTES.FEISHU_CALLBACK,
    handle: routeMeta(undefined, 'login'),
    ...lazyPage(
      () => import('@/pages/auth/FeishuCallbackPage'),
      'FeishuCallbackPage',
    ),
  },
]

if (import.meta.env.VITE_ENABLE_REGISTRATION === 'true') {
  authRoutes.push({
    path: ROUTES.REGISTER,
    handle: routeMeta(undefined, 'register'),
    ...lazyPage(() => import('@/pages/auth/RegisterPage'), 'RegisterPage'),
  })
}

// Temporary embed route — gated by env flag. See `src/pages/agent/embed/README.md`
// for the full removal checklist when the third-party requirement winds down.
// The import lives inside the conditional so the embed chunk is fully
// tree-shaken when the flag is off.
const embedRoutes: RouteObject[] =
  import.meta.env.VITE_ENABLE_AGENT_EMBED === 'true'
    ? [
        {
          path: '/agent/:id/embed',
          ...lazyPage(() => import('@/pages/agent/embed'), 'default'),
        },
      ]
    : []

/**
 * The share page and the chat widget are documents of their own
 * (`src/entrypoints/share.tsx`, `widget.tsx`); `main.tsx` hands a direct visit
 * over before this router exists. A link followed inside the app leaves it.
 */
const leaveForDocument: LoaderFunction = ({ request }) =>
  redirectDocument(request.url)

const standaloneRoutes: RouteObject[] = [
  ...authRoutes,
  { path: ROUTES.AGENT_SHARE, loader: leaveForDocument },
  { path: ROUTES.CHAT_WIDGET, loader: leaveForDocument },
  ...embedRoutes,
]

/** The signed-in application: the workbench frame and every page inside it. */
const workbenchRoute: RouteObject = {
  path: '/',
  // The workbench frame is code a signed-out visitor never runs, so it
  // loads beside the first page instead of with the entry. It has no loader
  // of its own: on a first visit it renders as soon as its code is in.
  ...lazyPage(() => import('@/components/layout/Layout'), 'Layout'),
  children: [
    {
      // A page that fails recovers inside the workbench: the rail and the
      // secondary panel stay, and the next navigation clears the error.
      errorElement: <PageErrorFallback />,
      // Strings load under the shell, so it stays mounted between pages.
      element: <RouteLocaleBoundary />,
      // On a first visit this stands in for the page until its code arrives,
      // inside the frame (see `whenRouterCanRender`).
      hydrateFallbackElement: <PagePending />,
      // What the frame reads on every page.
      loader: routeLoader(() =>
        import('@/components/layout/workbench-route-data').then(
          (module) => module.workbenchData,
        ),
      ),
      children: workbenchRoutes(),
    },
  ],
}

const topLevelRoutes: RouteObject[] = [
  {
    // Pages without the workbench load their strings around the whole page.
    element: <RouteLocaleBoundary />,
    children: standaloneRoutes,
  },
  workbenchRoute,
]

function workbenchRoutes(): RouteObject[] {
  return [
    {
      index: true,
      element: <Navigate to={ROUTES.HOME} replace />,
    },
    {
      path: ROUTES.HOME,
      handle: routeMeta('home', 'home'),
      ...lazyPage(
        () => import('@/pages/home'),
        'HomePage',
        () =>
          import('@/pages/home/home-route-data').then(
            (module) => module.homeData,
          ),
      ),
    },
    {
      path: '/mcp-chat',
      element: <MCPChatRedirect />,
    },
    {
      path: ROUTES.KNOWLEDGE,
      handle: routeMeta('knowledge', 'knowledge'),
      ...lazyPage(
        () => import('@/pages/knowledge/KnowledgeListPage'),
        'KnowledgeListPage',
        () =>
          import('@/pages/knowledge/knowledge-route-data').then(
            (module) => module.knowledgeListData,
          ),
      ),
    },
    ...skillRoutes,
    ...memoryRoutes,
    {
      path: ROUTES.EXPLORE,
      handle: routeMeta('explore', 'explore'),
      ...lazyPage(() => import('@/pages/explore'), 'ExplorePage'),
    },
    {
      path: ROUTES.SEARCH,
      handle: routeMeta('explore', 'search'),
      ...lazyPage(() => import('@/pages/search'), 'SearchListPage'),
    },
    {
      path: '/search/:id',
      handle: routeMeta('explore', 'searchApp'),
      ...lazyPage(
        () => import('@/pages/search/detail/SearchDetailPage'),
        'SearchDetailPage',
        () =>
          import('@/pages/search/search-route-data').then(
            (module) => module.searchDetailData,
          ),
      ),
    },
    {
      // Previewing a document belongs to the knowledge it came from.
      path: '/document/:docId/preview',
      handle: routeMeta('knowledge', 'documentPreview'),
      ...lazyPage(() => import('@/pages/document-preview'), 'default'),
    },
    {
      path: '/knowledge/create',
      handle: routeMeta('knowledge', 'knowledgeCreate'),
      ...lazyPage(
        () => import('@/pages/knowledge/KnowledgeCreatePage'),
        'KnowledgeCreatePage',
      ),
    },
    {
      // Keeps `import` from being read as a knowledge base id.
      path: '/knowledge/import',
      element: <Navigate to={ROUTES.KNOWLEDGE} replace />,
    },
    {
      path: '/knowledge/:id',
      handle: routeMeta('knowledge', 'knowledge'),
      ...lazyPage(
        () => import('@/pages/knowledge/KnowledgeDetailLayout'),
        'KnowledgeDetailLayout',
        () =>
          import('@/pages/knowledge/knowledge-route-data').then(
            (module) => module.knowledgeDetailData,
          ),
      ),
      children: [
        {
          index: true,
          element: <Navigate to="documents" replace />,
        },
        {
          path: 'documents',
          handle: routeMeta(undefined, 'knowledgeDocuments'),
          ...lazyPage(
            () => import('@/pages/knowledge/documents'),
            'KnowledgeDocumentsPage',
            () =>
              import('@/pages/knowledge/knowledge-route-data').then(
                (module) => module.knowledgeDocumentsData,
              ),
          ),
        },
        {
          path: 'search',
          handle: routeMeta(undefined, 'knowledgeRetrieval'),
          ...lazyPage(
            () => import('@/pages/knowledge/KnowledgeSearchPage'),
            'KnowledgeSearchPage',
          ),
        },
        {
          path: 'graph',
          handle: routeMeta(undefined, 'knowledgeGraph'),
          ...lazyPage(
            () => import('@/pages/knowledge/graph'),
            'KnowledgeGraphPage',
          ),
        },
        {
          path: 'logs',
          handle: routeMeta(undefined, 'knowledgeLogs'),
          ...lazyPage(
            () => import('@/pages/knowledge/logs'),
            'KnowledgeLogsPage',
          ),
        },
        {
          path: 'settings',
          handle: routeMeta(undefined, 'knowledgeSettings'),
          ...lazyPage(
            () => import('@/pages/knowledge/KnowledgeSettingsPage'),
            'KnowledgeSettingsPage',
          ),
        },
      ],
    },
    {
      path: '/knowledge/:id/documents/:docId/chunks',
      handle: routeMeta('knowledge', 'documentChunks'),
      ...lazyPage(() => import('@/pages/knowledge'), 'KnowledgeChunksLayout'),
      children: [
        {
          index: true,
          ...lazyPage(
            () => import('@/pages/knowledge/DocumentChunksPage'),
            'DocumentChunksPage',
          ),
        },
      ],
    },
    // Retired entries keep old links working.
    {
      path: '/documents',
      element: <Navigate to={ROUTES.KNOWLEDGE} replace />,
    },
    {
      path: '/workflow',
      element: <Navigate to={ROUTES.AGENTS} replace />,
    },
    {
      path: '/ai-tools',
      element: <Navigate to={ROUTES.AUTO_FILL} replace />,
    },
    {
      path: ROUTES.TOOLS,
      element: <Navigate to={ROUTES.AUTO_FILL} replace />,
    },
    {
      path: ROUTES.AUTO_FILL,
      handle: routeMeta('tools', 'autoFill'),
      ...lazyPage(() => import('@/pages/ai-tools'), 'AutoFillWorkbenchPage'),
    },
    {
      path: ROUTES.AGENTS,
      handle: routeMeta('agents', 'agents'),
      ...lazyPage(
        () => import('@/pages/agents'),
        'default',
        () =>
          import('@/pages/agents/agents-route-data').then(
            (module) => module.agentsData,
          ),
      ),
    },
    {
      path: ROUTES.AGENT_LOGS,
      handle: routeMeta('agents', 'agentLogs'),
      ...lazyPage(() => import('@/pages/agents/log'), 'default'),
    },
    {
      path: ROUTES.AGENT_TEMPLATES,
      handle: routeMeta('agents', 'agentTemplates'),
      ...lazyPage(() => import('@/pages/agents/templates'), 'default'),
    },
    {
      path: ROUTES.AGENT_LOG_REDIRECT,
      element: <AgentLogRedirect />,
    },
    {
      path: '/agent/:id',
      handle: routeMeta('agents', 'agentEditor'),
      ...lazyPage(
        () => import('@/pages/agent'),
        'default',
        () =>
          import('@/pages/agent/agent-route-data').then(
            (module) => module.agentCanvasData,
          ),
      ),
    },
    {
      path: ROUTES.AGENT_EXPLORE,
      handle: routeMeta('agents', 'agentExplore'),
      ...lazyPage(() => import('@/pages/agent/explore'), 'default'),
    },
    {
      path: ROUTES.DATAFLOW_RESULT,
      handle: routeMeta('agents', 'pipelineResult'),
      ...lazyPage(() => import('@/pages/agent/pipeline-result'), 'default'),
    },
    {
      path: ROUTES.MCP_SERVERS,
      element: <Navigate to={MCP_PATH} replace />,
    },
    {
      path: ROUTES.STUDIO,
      handle: routeMeta('agents', 'studio'),
      ...lazyPage(
        () => import('@/pages/studio'),
        'StudioPage',
        () =>
          import('@/pages/studio/studio-route-data').then(
            (module) => module.studioData,
          ),
      ),
    },
    {
      path: ROUTES.STUDIO_CREATE_APP,
      handle: routeMeta('agents', 'studioEditor'),
      ...lazyPage(
        () => import('@/pages/studio/CreateAppPage'),
        'CreateAppPage',
      ),
    },
    {
      path: ROUTES.SYSTEM,
      element: <Navigate to="/settings/system" replace />,
    },
    {
      path: '/dialogs',
      element: <Navigate to={ROUTES.STUDIO} replace />,
    },
    {
      path: '/dialog/:id/prompt-editor',
      element: <PromptEditorRedirect />,
    },
    settingsRoutes(),
    {
      path: '*',
      handle: routeMeta(undefined, 'notFound'),
      element: <NotFoundPage placement="surface" />,
    },
  ]
}

function settingsRoutes(): RouteObject {
  const page = (
    path: string,
    title: PageTitleKey,
    lazy: ReturnType<typeof lazyPage>,
  ): RouteObject => ({
    path,
    handle: routeMeta(undefined, title),
    ...lazy,
  })
  return {
    path: '/settings',
    handle: routeMeta('settings', 'settings'),
    ...lazyPage(
      () => import('@/pages/settings/SettingsLayout'),
      'SettingsLayout',
    ),
    children: [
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
    ],
  }
}

export const appRoutes: RouteObject[] = [
  {
    errorElement: <ErrorFallback />,
    // Every navigation loads the target's strings beside its code and data.
    middleware: [localeMiddleware],
    element: (
      <RouteDocument>
        <NavigationProgress />
        <RoutePreloader />
        <ShellLocaleBoundary />
      </RouteDocument>
    ),
    // Unknown addresses fall to the workbench's `*` route: a product 404 in
    // the shell once signed in, the login page (with the address kept) before.
    children: topLevelRoutes,
  },
]

registerRoutes(appRoutes)

let appRouter: ReturnType<typeof createBrowserRouter> | undefined

/**
 * The application's router, created on first use: creating it starts the
 * first navigation, which a document that mounts something else must not do.
 */
export function getAppRouter() {
  if (!appRouter) {
    startSignedOutVisitAtSignIn()
    // Before the router asks for any code, so the first requests are not
    // left waiting behind it.
    requestRouteData(window.location.pathname)
    appRouter = createBrowserRouter(appRoutes)
  }
  return appRouter
}

/**
 * A signed-out visit to a workbench address starts on the sign-in page.
 * Matching the address would make the router download the frame and the page
 * (their code is requested before any middleware runs), only for `AuthGuard`
 * to send the visitor away once they render. The return address travels as
 * `AuthGuard` sends it, in `location.state.from`, which React Router keeps in
 * the history entry under `usr`. `AuthGuard` still covers a sign-out later on.
 */
function startSignedOutVisitAtSignIn(): void {
  if (useAuthStore.getState().isAuthenticated) return
  const { pathname, search, hash } = window.location
  const inWorkbench = matchRoutes(appRoutes, pathname)?.some(
    ({ route }) => route === workbenchRoute,
  )
  if (!inWorkbench) return
  const expired = new URLSearchParams(search).get('expired') === 'true'
  window.history.replaceState(
    { usr: { from: `${pathname}${search}${hash}` } },
    '',
    `${ROUTES.LOGIN}${expired ? '?expired=true' : ''}`,
  )
}
