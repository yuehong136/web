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
import { warmDateFormat } from '@/utils/conversation-utils'

/** Sizes of the lists Home summarises; `useHomeOverview` asks for the same. */
export const HOME_KNOWLEDGE_PAGE_SIZE = 8
export const HOME_MCP_PAGE_SIZE = 100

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
  // For the recent work under the composer. In a task of its own, so the
  // requests above leave first.
  setTimeout(() => warmDateFormat(getCurrentLanguage()), 0)
}
