import type { QueryClient } from '@tanstack/react-query'
import type { ArtworkFilter } from '@/api/image-artworks'
import type { ImageBatch } from '@/api/image-generations'

export const artworkKeys = {
  all: (owner: string) => ['image-artworks', owner] as const,
  caps: (owner: string) => ['image-artwork-capabilities', owner] as const,
  list: (owner: string, filter: ArtworkFilter) =>
    [...artworkKeys.all(owner), 'list', filter] as const,
  work: (owner: string, work: string) =>
    [...artworkKeys.all(owner), 'detail', work] as const,
  versions: (owner: string, work: string, parent?: string) =>
    [...artworkKeys.work(owner, work), 'versions', parent] as const,
  version: (owner: string, work: string, id?: string) =>
    [...artworkKeys.work(owner, work), 'version', id] as const,
  templates: (owner: string, work: string) =>
    [...artworkKeys.work(owner, work), 'templates'] as const,
  impact: (owner: string, work: string, id?: string) =>
    [...artworkKeys.work(owner, work), 'impact', id] as const,
  suggestion: (owner: string, work: string, id: string, layer: string) =>
    [...artworkKeys.work(owner, work), 'suggestion', id, layer] as const,
  preview: (
    owner: string,
    work: string,
    id: string,
    layer: string,
    slot: string,
    revision: number,
  ) =>
    [
      ...artworkKeys.work(owner, work),
      'preview',
      id,
      layer,
      slot,
      revision,
    ] as const,
}

// The composer's branch tag keeps detail mounted while a paid job runs.
// Refresh the work and its pages, leaving immutable versions and proofs alone.
export function refreshPublishedWorks(
  client: QueryClient,
  owner: string,
  batches: ImageBatch[],
) {
  const workIds = new Set(
    batches.flatMap(({ artwork }) =>
      artwork?.link_state === 'ready' ? [artwork.id] : [],
    ),
  )
  if (!workIds.size) return
  void client.invalidateQueries({
    queryKey: artworkKeys.all(owner),
    predicate: ({ queryKey: key }) =>
      key[2] === 'list' ||
      (key[2] === 'detail' &&
        workIds.has(String(key[3])) &&
        (key.length === 4 || key[4] === 'versions')),
  })
}
