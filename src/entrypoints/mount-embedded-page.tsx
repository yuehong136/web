import type { ComponentType } from 'react'
import {
  createBrowserRouter,
  redirectDocument,
  RouterProvider,
} from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { RouteDocument } from '@/components/layout/route-document'
import { handleCaughtApplicationError } from '@/components/ui/error-boundary'
import { AppTooltipProvider } from '@/components/ui/tooltip-provider'
import { useDocumentLocale } from '@/hooks/use-document-locale'
import { queryClient } from '@/lib/query-client'
import { localeMiddleware } from '@/lib/route-data'
import { whenRouterReady } from '@/lib/route-loading'
import {
  RouteLocaleBoundary,
  ShellLocaleBoundary,
} from '@/locales/locale-boundary'
import { ErrorFallback } from '@/pages/error'
import { useResolvedAppearance } from '@/themes'
import {
  EMBEDDED_DOCUMENT_PATHS,
  type EmbeddedDocument,
} from './embedded-document'
import { mountWhenReady } from './render-root'
import { ClientRuntime } from './runtime-selection'

type EmbeddedRouter = ReturnType<typeof createBrowserRouter>

function EmbeddedApplication({ router }: { router: EmbeddedRouter }) {
  const appearance = useResolvedAppearance()
  useDocumentLocale()
  return (
    <QueryClientProvider client={queryClient}>
      <AppTooltipProvider>
        <RouterProvider
          router={router}
          onError={handleCaughtApplicationError}
        />
      </AppTooltipProvider>
      <Toaster
        theme={appearance.resolvedMode === 'dark' ? 'dark' : 'light'}
        position="top-right"
        richColors
        closeButton
      />
    </QueryClientProvider>
  )
}

/**
 * Mounts one page served to other sites as a document of its own: a router
 * holding that page alone, the query client, toasts and strings, without the
 * workbench, the command palette or the signed-in session start-up. Visitors
 * are identified by the token in the address, so the product account stored
 * in this browser is neither refreshed nor signed out here. Any other
 * address belongs to the application and loads it.
 */
export function mountEmbeddedPage(
  document: EmbeddedDocument,
  Page: ComponentType,
  runtime: ClientRuntime = ClientRuntime.WEB,
): void {
  const router = createBrowserRouter([
    {
      errorElement: <ErrorFallback />,
      middleware: [localeMiddleware],
      element: (
        <RouteDocument>
          <ShellLocaleBoundary>
            <RouteLocaleBoundary />
          </ShellLocaleBoundary>
        </RouteDocument>
      ),
      children: [
        { path: EMBEDDED_DOCUMENT_PATHS[document], Component: Page },
        { path: '*', loader: ({ request }) => redirectDocument(request.url) },
      ],
    },
  ])
  mountWhenReady(
    <EmbeddedApplication router={router} />,
    runtime,
    whenRouterReady(router),
  )
}
