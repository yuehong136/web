import { useCallback, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetchAgentList } from '@/hooks/use-agent-request'
import { useSearchDraft } from '@/hooks/use-search-draft'
import { ownerPage } from '@/utils/owner-filter'
import {
  agentListRequest,
  readAgentListState,
  writeAgentListState,
  type AgentListState,
} from '../agent-list-params'

const NO_FILTERS = { type: [], tags: [], owners: [] }

/**
 * The agents page's list. The address holds what is being looked at, so back,
 * reload and a copied link show the same agents.
 */
export function useAgentListState() {
  const [searchParams, setSearchParams] = useSearchParams()
  const params = useMemo(() => readAgentListState(searchParams), [searchParams])

  const update = useCallback(
    (change: Partial<AgentListState>, replace = false) => {
      const next = writeAgentListState(searchParams, { ...params, ...change })
      const current = writeAgentListState(searchParams, params)
      if (next.toString() === current.toString()) return
      setSearchParams(next, { replace, preventScrollReset: true })
    },
    [params, searchParams, setSearchParams],
  )
  const search = useSearchDraft(params.keywords, (keywords) =>
    update({ keywords, page: 1 }, true),
  )

  const query = useFetchAgentList(agentListRequest(params))
  const { rows: agents, total } = useMemo(
    () =>
      ownerPage(
        query.catalog ?? query.agents,
        query.total,
        params.owners,
        params.page,
        params.pageSize,
      ),
    [query.catalog, query.agents, query.total, params],
  )

  // The last agent of the last page is gone, or the address was too high.
  // There are agents, only no rows to keep: that is loading, not empty.
  const lastPage = Math.max(1, Math.ceil(total / params.pageSize))
  const settled = !query.isLoading && !query.isFetching && !query.isError
  const pastTheEnd =
    settled && !agents.length && total > 0 && params.page > lastPage
  useEffect(() => {
    if (pastTheEnd) update({ page: lastPage }, true)
  }, [pastTheEnd, lastPage, update])

  const filterCount =
    params.type.length + params.tags.length + params.owners.length

  return {
    ...params,
    agents,
    total,
    query,
    isLoading:
      query.isLoading || pastTheEnd || (query.isFetching && !agents.length),
    filterCount,
    filtered: filterCount > 0 || params.keywords !== '',
    search,
    /** Every change of what is listed starts again at its first page. */
    change: (
      change: Partial<Omit<AgentListState, 'page' | 'keywords' | 'time'>>,
    ) => update({ ...change, page: 1 }),
    /** How the rows are written, not which rows: no step to go back to. */
    setTime: (time: AgentListState['time']) => update({ time }, true),
    setPage: (page: number) => update({ page }),
    clearFilters: () => update({ ...NO_FILTERS, page: 1 }),
    reset: () => {
      search.reset()
      update({ ...NO_FILTERS, keywords: '', page: 1 })
    },
  }
}
