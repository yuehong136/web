import {
  useCallback,
  useSyncExternalStore,
  useState,
  type ComponentProps,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileQuestion, ImageOff } from 'lucide-react'
import { creative } from '@/api/creative'
import type { Asset } from '@/api/creative-document'
import { audioSamples, TICK } from './dialogue-clock'
import { useText } from './common'

export type Space = { owner: string; pid: string; sharedBranch?: string }
// The same decoded media may appear in both monitors and several thumbnails.
const urls = new WeakMap<Blob, { url: string; refs: number }>()
export function useObjectUrl(blob?: Blob) {
  const subscribe = useCallback(() => {
    if (!blob) return () => {}
    const ref = urls.get(blob) ?? { url: URL.createObjectURL(blob), refs: 0 }
    urls.set(blob, ref)
    ref.refs++
    return () => {
      if (--ref.refs === 0) {
        urls.delete(blob)
        URL.revokeObjectURL(ref.url)
      }
    }
  }, [blob])
  return useSyncExternalStore(
    subscribe,
    () => (blob ? urls.get(blob)?.url : undefined),
    () => undefined,
  )
}

export function useMedia(
  space: Space,
  asset?: Pick<Asset, 'id' | 'variants'>,
  variant: 'proxy' | 'poster' = 'proxy',
) {
  const { data, isError, refetch } = useQuery({
    queryKey: [
      'creative',
      space.owner,
      'bytes',
      space.pid,
      asset?.id,
      variant,
      ...(space.sharedBranch ? [space.sharedBranch] : []),
    ],
    queryFn: ({ signal }) =>
      creative.content(
        space.pid,
        asset!.id,
        variant,
        signal,
        space.sharedBranch,
      ),
    enabled: !!asset && asset.variants.includes(variant),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    gcTime: space.sharedBranch ? 0 : variant === 'poster' ? 90000 : 4000,
  })
  return { url: useObjectUrl(data), blob: data, isError, refetch }
}

export function Waveform({
  asset,
  from = 0,
  frames = audioSamples(asset) / TICK,
}: {
  asset: Asset
  from?: number
  frames?: number
}) {
  const env = asset.properties.waveform ?? []
  const width = env.length || 1
  const mult = width / Math.max(1, audioSamples(asset) / TICK)
  const gain = 25 / Math.max(1, ...env)
  return (
    <svg
      className="cs-wave"
      aria-hidden="true"
      viewBox={[from * mult, 0, Math.max(0.01, frames * mult), 54].join(' ')}
      preserveAspectRatio="none"
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth=".64"
        d={env
          .map(
            (v, i) =>
              'M' +
              (i + 0.5) +
              ' ' +
              (27 - v * gain) +
              'v' +
              Math.max(1, v * gain * 2),
          )
          .join(' ')}
      />
    </svg>
  )
}

export function useVisible<T extends HTMLElement>(margin = '120px') {
  const [visible, set] = useState(typeof IntersectionObserver === 'undefined')
  // A queued take first renders a placeholder. Subscribe when its poster
  // actually mounts and disconnect on replacement or route suspension.
  const ref = useCallback(
    (node: T | null) => {
      if (!node || typeof IntersectionObserver === 'undefined') return
      const observer = new IntersectionObserver(
        ([entry]) => set(entry.isIntersecting),
        { rootMargin: margin },
      )
      observer.observe(node)
      return () => observer.disconnect()
    },
    [margin],
  )
  return { ref, visible }
}

export function Poster({
  space,
  asset,
  detail = false,
  ...props
}: { space: Space; asset: Asset; detail?: boolean } & Omit<
  ComponentProps<'img'>,
  'alt' | 'src'
>) {
  const large =
    detail && asset.kind === 'image' && asset.variants.includes('proxy')
  const { url, isError } = useMedia(space, asset, large ? 'proxy' : 'poster')
  const tx = useText()
  if (asset.kind === 'audio') return <Waveform asset={asset} />
  return isError ? (
    <ImageOff aria-label={tx('media_offline')} className="size-icon-md" />
  ) : url ? (
    <img alt="" src={url} draggable={false} decoding="async" {...props} />
  ) : null
}

export function Missing() {
  const tx = useText()
  return (
    <FileQuestion
      aria-label={tx('source_missing')}
      className="size-icon-lg text-fg-subtle"
    />
  )
}
