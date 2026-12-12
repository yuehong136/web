import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { agentAPI } from '@/api/agent'
import {
  normalizeParserPipelinePage,
  type ParserPipeline,
} from '@/components/knowledge/document-parser/catalog'

const PAGE_SIZE = 50
const LOOKUP_FRESHNESS_MS = 5000
export const documentParserPipelineKeys = {
  scope: (actorKey: number, datasetId: string, tenantId: string) =>
    [
      'document-parser-pipelines',
      actorKey,
      datasetId,
      tenantId,
      'dataflow_canvas',
    ] as const,
  list: (
    actorKey: number,
    datasetId: string,
    tenantId: string,
    keywords: string,
    page = 1,
  ) =>
    [
      ...documentParserPipelineKeys.scope(actorKey, datasetId, tenantId),
      'list',
      keywords,
      PAGE_SIZE,
      page,
    ] as const,
  selected: (
    actorKey: number,
    datasetId: string,
    tenantId: string,
    id: string,
  ) =>
    [
      ...documentParserPipelineKeys.scope(actorKey, datasetId, tenantId),
      'selected',
      id,
      PAGE_SIZE,
    ] as const,
}

export function useDocumentParserPipelines({
  open,
  datasetId,
  tenantId,
  actorKey,
  keywords,
  selectedId,
  page = 1,
}: {
  open: boolean
  datasetId: string
  tenantId: string
  actorKey: number
  keywords: string
  selectedId: string
  page?: number
}) {
  const client = useQueryClient()
  const pageOptions = (pageNumber: number, search: string) =>
    queryOptions({
      queryKey: documentParserPipelineKeys.list(
        actorKey,
        datasetId,
        tenantId,
        search,
        pageNumber,
      ),
      queryFn: async () =>
        normalizeParserPipelinePage(
          await agentAPI.listAgents({
            page: pageNumber,
            page_size: PAGE_SIZE,
            keywords: search,
            canvas_category: 'dataflow_canvas',
          }),
          tenantId,
          pageNumber,
          PAGE_SIZE,
        ),
      retry: false,
      staleTime: (query) =>
        query.state.data?.rows.length ? LOOKUP_FRESHNESS_MS : 0,
    })
  const selectedKey = (id: string) =>
    documentParserPipelineKeys.selected(actorKey, datasetId, tenantId, id)
  const active = !!datasetId && !!tenantId
  // A closed field needs only its saved value, not an unfiltered result set.
  const list = useQuery({
    ...pageOptions(page, keywords),
    enabled: active && open,
  })
  // Search and the first page cannot establish that a retained selection disappeared.
  const selected = useQuery<ParserPipeline | null>({
    queryKey: selectedKey(selectedId),
    enabled: active && !!selectedId,
    // A pick already supplied the row. Do not immediately rescan the whole catalog.
    staleTime: (query) => (query.state.data ? LOOKUP_FRESHNESS_MS : 0),
    queryFn: async ({ signal }) => {
      for (let n = 1; ; n += 1) {
        signal.throwIfAborted()
        // Reuse the list request, including an in-flight unfiltered first page.
        const result = await client.fetchQuery(pageOptions(n, ''))
        const found = result.rows.find((row) => row.id === selectedId)
        if (found) return found
        if (n * PAGE_SIZE >= result.total) return null
      }
    },
    retry: false,
  })
  const rows = list.data?.rows ?? []
  const currentRow = rows.find((row) => row.id === selectedId)
  const selectedRow = currentRow ?? selected.data
  return {
    isError: open && list.isError,
    selectedFailed: selected.isError,
    retry: () => {
      if (open && list.isError) void list.refetch()
      if (selected.isError) void selected.refetch()
    },
    isPending: active && open && list.isPending,
    hasNextPage: !!list.data && page * PAGE_SIZE < list.data.total,
    rows,
    rememberSelection: (id: string) => {
      const row = rows.find((item) => item.id === id)
      if (row) client.setQueryData(selectedKey(id), row)
    },
    selectedRow,
    selectedLoading:
      active && !!selectedId && selected.isPending && !selectedRow,
    selectedUnavailable:
      !!selectedId &&
      (!active ||
        (!currentRow && selected.isError) ||
        (!selected.isPending && !selectedRow)),
  }
}
