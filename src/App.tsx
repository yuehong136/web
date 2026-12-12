import { lazy, Suspense, useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { handleCaughtApplicationError } from '@/components/ui/error-boundary'
import { AppTooltipProvider } from '@/components/ui/tooltip-provider'
import { queryClient } from './lib/query-client'
import { getAppRouter } from './lib/router'
import { initializeStores } from './stores'
import { useDocumentLocale } from '@/hooks/use-document-locale'
import { PlatformProvider, type ApplicationComposition } from './platform'
import { useResolvedAppearance } from '@/themes'

/**
 * TanStack Query devtools are a development aid. Their floating button sits
 * over the bottom-right corner, where sheets and dialogs keep their primary
 * action, so they load only on request (`VITE_QUERY_DEVTOOLS=true` in a
 * local env file). Production builds never include them.
 */
const QueryDevtools =
  import.meta.env.DEV && import.meta.env.VITE_QUERY_DEVTOOLS === 'true'
    ? lazy(() =>
        import('@tanstack/react-query-devtools').then((module) => ({
          default: module.ReactQueryDevtools,
        })),
      )
    : null

export interface ApplicationProps {
  readonly composition: ApplicationComposition
}

export function Application({ composition }: ApplicationProps) {
  const appearance = useResolvedAppearance()
  const isDark = appearance.resolvedMode === 'dark'

  // 初始化stores
  useEffect(() => {
    initializeStores()
  }, [])

  useDocumentLocale()

  return (
    <PlatformProvider composition={composition}>
      <QueryClientProvider client={queryClient}>
        <AppTooltipProvider>
          <RouterProvider
            router={getAppRouter()}
            onError={handleCaughtApplicationError}
          />
        </AppTooltipProvider>
        <Toaster
          theme={isDark ? 'dark' : 'light'}
          position="top-right"
          richColors
          closeButton
        />
        {QueryDevtools ? (
          <Suspense fallback={null}>
            <QueryDevtools initialIsOpen={false} />
          </Suspense>
        ) : null}
      </QueryClientProvider>
    </PlatformProvider>
  )
}

export default Application
