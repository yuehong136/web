import { tenantModelsQueryOptions } from '@/hooks/use-model-provider-request'
import { imageGalleryOptions } from '@/hooks/use-image-generation-request'
import { videoHistoryOptions, videoOwner } from '@/hooks/use-video-request'
import { useAuthStore } from '@/stores/auth'
import { prime, type RoutePrefetch } from '@/lib/route-data'

export const imagesData: RoutePrefetch = ({ queryClient }) => {
  prime(queryClient, tenantModelsQueryOptions())
  void queryClient
    .infiniteQuery(imageGalleryOptions(useAuthStore.getState().user?.id))
    .catch(() => {
      // The gallery hook owns request errors.
    })
}

export const videosData: RoutePrefetch = ({ queryClient }) => {
  prime(queryClient, tenantModelsQueryOptions())
  void queryClient
    .infiniteQuery(videoHistoryOptions(videoOwner(useAuthStore.getState())))
    .catch(() => {
      // The history hook owns request errors.
    })
}
