import {
  DIALOG_APPS_PAGE_SIZE,
  dialogListQueryOptions,
} from '@/hooks/use-dialog-apps'
import { knowledgeListQueryOptions } from '@/hooks/use-knowledge-request'
import { myLLMsQueryOptions } from '@/hooks/use-llm-request'
import { mcpServerListQueryOptions } from '@/hooks/use-mcp-request'
import { modelDefaultsQueryOptions } from '@/hooks/use-model-provider-request'
import { prime, type RoutePrefetch } from '@/lib/route-data'
import { getCurrentLanguage } from '@/locales/i18n'

/** Sizes of the lists Home summarises; `useHomeOverview` asks for the same. */
export const HOME_KNOWLEDGE_PAGE_SIZE = 8
export const HOME_MCP_PAGE_SIZE = 100

/**
 * Prepares the dates of the recent work under the composer
 * (`formatRelativeTime` writes these fields for anything over a week old).
 *
 * The first date a browser formats in a language is by far the dearest: it
 * builds that language's patterns first (Chrome at 4x CPU slowdown: 37 ms for
 * English, 95 ms for Chinese, about 1 ms for later ones). Done while the page
 * still waits for its code, that is not part of its first render. Written out
 * here because importing the formatter would split its file in two and cost
 * the page a request; the test holds the two together.
 */
const warmDateFormat = (): void => {
  new Date().toLocaleDateString(getCurrentLanguage(), {
    month: 'short',
    day: 'numeric',
  })
}

/** Home's first requests: what the composer and the overview read on mount. */
export const homeData: RoutePrefetch = ({ queryClient }) => {
  prime(
    queryClient,
    dialogListQueryOptions({
      keywords: '',
      page: 1,
      page_size: DIALOG_APPS_PAGE_SIZE,
    }),
  )
  prime(
    queryClient,
    knowledgeListQueryOptions({ page_size: HOME_KNOWLEDGE_PAGE_SIZE }),
  )
  prime(
    queryClient,
    mcpServerListQueryOptions({ page_size: HOME_MCP_PAGE_SIZE }),
  )
  prime(queryClient, myLLMsQueryOptions())
  prime(queryClient, modelDefaultsQueryOptions())
  // In a task of its own, so the requests above leave first.
  setTimeout(warmDateFormat, 0)
}
