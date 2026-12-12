import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  channelAPI,
  channelErrorMessageKey,
  type ChannelPairing,
  type ChannelPairingScope,
} from '@/api/channel'
import { channelKeys } from '@/hooks/use-channel-request'

type Status = ChannelPairing['status'] | 'unavailable' | 'denied' | 'changed'

const pairingFailure = (error: unknown): Status => {
  switch (channelErrorMessageKey(error, '')) {
    case 'channel.errorCodes.CHANNEL_NOT_ACCESSIBLE':
    case 'channel.errorCodes.CHANNEL_TARGET_NOT_ACCESSIBLE':
      return 'denied'
    case 'channel.errorCodes.INVALID_CHANNEL_CONFIGURATION':
      return 'changed'
    default:
      return 'unavailable'
  }
}

const validPng = (src: unknown): src is string =>
  typeof src === 'string' &&
  src.length <= 256 * 1024 &&
  /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(src)

/**
 * The dialog owns this one-time image. Only a public state name can resolve
 * into Query, even on a failed request. The key and mount are unique to one
 * opening, channel, binding and generation.
 */
export const useChannelPairing = (id: string, scope: ChannelPairingScope) => {
  const instance = useId()
  const client = useQueryClient()
  const [image, setImage] = useState<{ src: string; expiresAt: number } | null>(
    null,
  )
  const previous = useRef<Status | null>(null)

  const query = useQuery<Status>({
    queryKey: channelKeys.pairing(
      id,
      scope.binding_id,
      scope.generation,
      instance,
    ),
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: ({ state: { data } }) => {
      // A device logout reports error briefly before the gateway restarts.
      if (data === 'error') return 4000
      return data &&
        ['waiting', 'connecting', 'qr', 'connected', 'disconnected'].includes(
          data,
        )
        ? 2000
        : false
    },
    queryFn: async ({ signal }): Promise<Status> => {
      let snapshot: ChannelPairing
      try {
        snapshot = await channelAPI.pairing(id, scope, signal)
      } catch (error) {
        signal.throwIfAborted()
        setImage(null)
        return pairingFailure(error)
      }
      signal.throwIfAborted()
      if (
        snapshot?.binding_id !== scope.binding_id ||
        snapshot.generation !== scope.generation
      ) {
        setImage(null)
        return 'changed'
      }
      const { status, qr_data_url: src, expires_at } = snapshot
      if (status === 'qr' && validPng(src) && typeof expires_at === 'number') {
        const expiresAt = expires_at * 1000
        const ttl = expiresAt - Date.now()
        if (ttl > 0 && ttl <= 60000) {
          setImage({ src, expiresAt })
          return 'qr'
        }
        setImage(null)
        return 'expired'
      }
      setImage(null)
      switch (status) {
        case 'connected':
        case 'waiting':
        case 'connecting':
        case 'expired':
        case 'disconnected':
        case 'error':
          return status
        default:
          return 'unavailable'
      }
    },
  })

  // A pending or hung poll must never extend the lifetime of the last image.
  useLayoutEffect(() => {
    if (!image) return
    const timer = window.setTimeout(
      () => setImage(null),
      Math.max(0, image.expiresAt - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [image])

  const status =
    query.data === 'qr' && !image ? 'expired' : (query.data ?? 'waiting')
  useLayoutEffect(() => {
    if (
      previous.current !== status &&
      (status === 'connected' ||
        previous.current === 'connected' ||
        status === 'changed')
    ) {
      void client.invalidateQueries({ queryKey: channelKeys.lists() })
    }
    previous.current = status
  }, [client, status])

  return {
    status,
    src: status === 'qr' ? image?.src : undefined,
    clearImage: () => setImage(null),
    refreshing: query.isFetching,
    refresh: () => {
      setImage(null)
      void query.refetch()
    },
  }
}
