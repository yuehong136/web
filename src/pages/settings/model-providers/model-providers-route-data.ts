import {
  modelDefaultsQueryOptions,
  modelProvidersQueryOptions,
  tenantModelsQueryOptions,
} from '@/hooks/use-model-provider-request'
import { prime, type RoutePrefetch } from '@/lib/route-data'

/** The three lists the model providers page shows on arrival. */
export const modelProvidersData: RoutePrefetch = ({ queryClient }) => {
  prime(queryClient, modelProvidersQueryOptions())
  prime(queryClient, tenantModelsQueryOptions())
  prime(queryClient, modelDefaultsQueryOptions())
}
