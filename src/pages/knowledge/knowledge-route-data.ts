import { documentFilterQueryOptions } from '@/hooks/use-document-request'
import {
  knowledgeDetailQueryOptions,
  knowledgeListQueryOptions,
} from '@/hooks/use-knowledge-request'
import { prime, type RoutePrefetch } from '@/lib/route-data'
import { DEFAULT_PAGE_SIZE } from './list/constants'

/** The knowledge list as `useKnowledgeListPage` first asks for it. */
export const knowledgeListData: RoutePrefetch = ({ queryClient }) => {
  prime(
    queryClient,
    knowledgeListQueryOptions({
      page: 1,
      page_size: DEFAULT_PAGE_SIZE,
      orderby: 'update_time',
      desc: true,
      keywords: '',
      include_parsing_status: true,
    }),
  )
}

/** The knowledge base every page under `/knowledge/:id` reads. */
export const knowledgeDetailData: RoutePrefetch = ({ params, queryClient }) => {
  if (params.id) prime(queryClient, knowledgeDetailQueryOptions(params.id))
}

/** The filters above a knowledge base's document table. */
export const knowledgeDocumentsData: RoutePrefetch = ({
  params,
  queryClient,
}) => {
  if (params.id) prime(queryClient, documentFilterQueryOptions(params.id))
}
