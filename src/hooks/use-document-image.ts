import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import {
  documentImageKeys,
  readDocumentImage,
  resolveDocumentImageUrl,
  resolveSharedRunImageUrl,
  type DocumentImageSource,
  type SharedRun,
} from '@/api/document-images'
import {
  getDocumentImageEpoch,
  subscribeDocumentImageEpoch,
  createDocumentImageLeaseStore,
  openDocumentImageWindow,
} from '@/lib/document-image-resources'
import { useAuthStore } from '@/stores/auth'

/** An authorised iframe has a host JWT in the API client, independent of the account store. */
export const DocumentImageAccess = createContext<boolean | 'host'>(true)

/**
 * Share visits own a separate image cache. Neither token nor account belongs
 * in a shared query key.
 */
export const SharedRunImages = createContext<
  (SharedRun & { visit: string }) | null
>(null)

export function useDocumentImageEpoch() {
  return useSyncExternalStore(
    subscribeDocumentImageEpoch,
    getDocumentImageEpoch,
    getDocumentImageEpoch,
  )
}

export function useDocumentImage(source: DocumentImageSource | null) {
  const epoch = useDocumentImageEpoch()
  const access = useContext(DocumentImageAccess)
  const allowSignedInImages = access !== false
  const sharedRun = useContext(SharedRunImages)
  const viaShare = source?.kind === 'canonical' ? null : sharedRun
  const hasReadableSource = !!source && (allowSignedInImages || !!viaShare)
  const signedIn = useAuthStore(
    (state) => !!state.isAuthenticated && !!state.user?.id && !!state.token,
  )
  const authenticated = !!viaShare || access === 'host' || (signedIn && access)
  let sourceUrl = ''
  let sourceError: APIError | undefined
  try {
    if (source && viaShare)
      sourceUrl = resolveSharedRunImageUrl(viaShare, source)
    else if (source && allowSignedInImages)
      sourceUrl = resolveDocumentImageUrl(source)
  } catch (error) {
    sourceError = error as APIError
  }
  const query = useQuery({
    queryKey: viaShare
      ? [...documentImageKeys.image(epoch, sourceUrl), 'share', viaShare.visit]
      : documentImageKeys.image(epoch, sourceUrl),
    queryFn: ({ signal }) => readDocumentImage(source!, signal, viaShare),
    enabled: !!source && !!sourceUrl && authenticated,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnReconnect: false,
  })
  const leaseStore = useMemo(
    () =>
      createDocumentImageLeaseStore(
        authenticated ? (query.data ?? null) : null,
        epoch,
        sourceUrl,
      ),
    [query.data, authenticated, epoch, sourceUrl],
  )
  const objectUrl = useSyncExternalStore(
    leaseStore.subscribe,
    leaseStore.getSnapshot,
    leaseStore.getServerSnapshot,
  )
  const error =
    sourceError ??
    (!authenticated && hasReadableSource
      ? new APIError(401, '401', 'Unauthorized')
      : query.error)
  return {
    objectUrl,
    error,
    canSignIn: access === true && !viaShare,
    isLoading: hasReadableSource && !error && !objectUrl,
    retry: () => {
      if (authenticated && sourceUrl) void query.refetch()
    },
    openInNewWindow: (title: string) =>
      !!objectUrl &&
      !!query.data &&
      openDocumentImageWindow(query.data, epoch, title, sourceUrl),
  }
}
