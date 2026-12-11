import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/application-reset.css'
import '@ant-design/x-markdown/dist/x-markdown.css'
// Bundled with the app so Web and offline Desktop render the Mist preset alike.
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@/index.css'
import { i18nReady } from '@/locales/i18n'
import {
  ErrorBoundary,
  handleCaughtApplicationError,
} from '@/components/ui/error-boundary'
import { initTheme } from '@/themes'
import type { ClientRuntime } from './runtime-selection'

function getApplicationRoot(): HTMLElement {
  const root = document.getElementById('root')
  if (!root) {
    throw new Error('Application root is unavailable.')
  }
  return root
}

function renderRoot(node: ReactNode, runtime: ClientRuntime): void {
  document.documentElement.dataset.clientRuntime = runtime
  initTheme()

  createRoot(getApplicationRoot(), {
    onCaughtError: handleCaughtApplicationError,
  }).render(
    <StrictMode>
      <ErrorBoundary onRetry={() => window.location.reload()}>
        {node}
      </ErrorBoundary>
    </StrictMode>,
  )
}

/**
 * Renders a document's React tree once its strings are in and whatever else
 * the first paint needs (`ready`) has settled. Until then the document keeps
 * the placeholder it was served with, so the first React paint is the real
 * page in the user's language, never an empty frame. A failed load still
 * renders: the locale boundary and the route error pages report it.
 */
export function mountWhenReady(
  node: ReactNode,
  runtime: ClientRuntime,
  ready: Promise<unknown> = Promise.resolve(),
): void {
  void Promise.allSettled([i18nReady, ready]).then(() =>
    renderRoot(node, runtime),
  )
}
