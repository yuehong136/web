import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { workbenchData } from '@/components/layout/workbench-route-data'
import {
  agentDetailQueryOptions,
  useFetchAgent,
  useFetchAgentList,
  useFetchVersionList,
} from '@/hooks/use-agent-query'
import { useFetchDialogList } from '@/hooks/use-dialog-apps'
import { useFetchDocumentFilter } from '@/hooks/use-document-request'
import { useFetchKnowledgeDetail } from '@/hooks/use-knowledge-request'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import {
  useModelDefaults,
  useModelProviders,
  useTenantModels,
} from '@/hooks/use-model-provider-request'
import { useFetchSearchDetail } from '@/hooks/use-search-request'
import { useFetchJoinedTeams } from '@/hooks/use-team-request'
import { useRunList, useRunTarget } from '@/hooks/use-run-target'
import { agentCanvasData } from '@/pages/agent/agent-route-data'
import { agentRunsData } from '@/pages/agent/runs/runs-route-data'
import { AGENTS_PAGE_SIZE, agentsData } from '@/pages/agents/agents-route-data'
import { useHomeOverview } from '@/pages/home/hooks/use-home-overview'
import { useImageGallery } from '@/hooks/use-image-generation-request'
import { useVideoHistory } from '@/hooks/use-video-request'
import { imagesData, videosData } from '@/pages/media-route-data'
import { homeData } from '@/pages/home/home-route-data'
import {
  knowledgeDetailData,
  knowledgeDocumentsData,
  knowledgeListData,
} from '@/pages/knowledge/knowledge-route-data'
import { useKnowledgeListPage } from '@/pages/knowledge/list/use-knowledge-list-page'
import { searchDetailData } from '@/pages/search/search-route-data'
import { modelProvidersData } from '@/pages/settings/model-providers/model-providers-route-data'
import {
  STUDIO_APPS_PAGE_SIZE,
  studioData,
} from '@/pages/studio/studio-route-data'
import type { RoutePrefetch } from '../route-data'

/**
 * A loader helps only when it asks for exactly what the page asks for on
 * mount: the same key, so the page's hook joins the request already on its
 * way. Each case mounts the hooks a page reads first and compares the cache
 * entries they open with the ones the page's loader opens.
 */
const cases: Array<{
  page: string
  prefetch: RoutePrefetch
  params?: Record<string, string>
  usePage: () => void
}> = [
  {
    page: 'workbench frame',
    prefetch: workbenchData,
    usePage: () => void useFetchJoinedTeams(),
  },
  {
    page: 'Home',
    prefetch: homeData,
    usePage: () => {
      useHomeOverview()
      useFetchMyLLMs()
      useModelDefaults()
    },
  },
  {
    page: 'knowledge list',
    prefetch: knowledgeListData,
    usePage: () => void useKnowledgeListPage(),
  },
  {
    page: 'knowledge base',
    prefetch: knowledgeDetailData,
    params: { id: 'kb-1' },
    usePage: () => void useFetchKnowledgeDetail('kb-1'),
  },
  {
    page: 'knowledge documents',
    prefetch: knowledgeDocumentsData,
    params: { id: 'kb-1' },
    usePage: () => void useFetchDocumentFilter('kb-1'),
  },
  {
    page: 'agents',
    prefetch: agentsData,
    // As `AgentsPage` first asks: page one, no keyword, tags or kind.
    usePage: () =>
      void useFetchAgentList({
        page: 1,
        page_size: AGENTS_PAGE_SIZE,
        keywords: '',
        tags: [],
        canvas_type: undefined,
      }),
  },
  {
    page: 'agent canvas',
    prefetch: agentCanvasData,
    params: { id: 'agent-1' },
    usePage: () => {
      useFetchAgent('agent-1')
      useFetchVersionList('agent-1')
    },
  },
  {
    page: 'reliable runs',
    prefetch: agentRunsData,
    params: { id: 'agent-1' },
    usePage: () => {
      useFetchAgent('agent-1')
      useRunTarget('agent-1')
      useRunList('agent-1')
    },
  },
  {
    page: 'search app',
    prefetch: searchDetailData,
    params: { id: 'search-1' },
    usePage: () => void useFetchSearchDetail('search-1'),
  },
  {
    page: 'images',
    prefetch: imagesData,
    usePage: () => {
      useTenantModels()
      useImageGallery()
    },
  },
  {
    page: 'videos',
    prefetch: videosData,
    usePage: () => {
      useTenantModels()
      useVideoHistory()
    },
  },
  {
    page: 'studio',
    prefetch: studioData,
    usePage: () => void useFetchDialogList(STUDIO_APPS_PAGE_SIZE),
  },
  {
    page: 'model providers',
    prefetch: modelProvidersData,
    usePage: () => {
      useModelProviders()
      useTenantModels()
      useModelDefaults()
    },
  },
]

const createClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } })
const hashes = (client: QueryClient) =>
  client
    .getQueryCache()
    .getAll()
    .map((query) => query.queryHash)
    .sort()

function Probe({ usePage }: { usePage: () => void }): ReactNode {
  usePage()
  return null
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // Requests stay pending: only the keys they are filed under matter here.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise<Response>(() => undefined)),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it.each(cases)(
  'the $page loader opens the cache entries its page reads on mount',
  async ({ prefetch, params = {}, usePage }) => {
    const primed = createClient()
    prefetch({
      params,
      url: new URL('http://localhost/'),
      queryClient: primed,
    })

    const mounted = createClient()
    const root = createRoot(document.createElement('div'))
    await act(async () =>
      root.render(
        <QueryClientProvider client={mounted}>
          <MemoryRouter>
            <Probe usePage={usePage} />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    )

    expect(hashes(primed).length).toBeGreaterThan(0)
    expect(hashes(mounted)).toEqual(expect.arrayContaining(hashes(primed)))

    await act(async () => root.unmount())
    primed.clear()
    mounted.clear()
  },
)

it('reads an agent again each time its canvas is opened', async () => {
  // The canvas saves all of what it was opened with, also over what somebody
  // else has saved since this copy was read.
  const client = createClient()
  client.setDefaultOptions({ queries: { staleTime: 300_000 } })
  const { queryKey } = agentDetailQueryOptions('agent-1')
  client.setQueryData(queryKey, { id: 'agent-1' } as never)
  agentCanvasData({
    params: { id: 'agent-1' },
    url: new URL('http://localhost/agent/agent-1'),
    queryClient: client,
  })
  expect(client.getQueryState(queryKey)?.fetchStatus).toBe('fetching')
  client.clear()
})
