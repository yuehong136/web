import { dialogListQueryOptions } from '@/hooks/use-dialog-apps'
import { prime, type RoutePrefetch } from '@/lib/route-data'

/** The studio list's page size. */
export const STUDIO_APPS_PAGE_SIZE = 12

/** The first page of apps, as the studio list asks for it. */
export const studioData: RoutePrefetch = ({ queryClient }) => {
  prime(
    queryClient,
    dialogListQueryOptions({
      keywords: '',
      page: 1,
      page_size: STUDIO_APPS_PAGE_SIZE,
    }),
  )
}
