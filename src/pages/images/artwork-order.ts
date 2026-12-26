import type { ImageBatch } from '@/api/image-generations'

/** One picture in the order the viewer goes through them. */
export interface ArtworkStop {
  batch: ImageBatch
  index: number
}

/**
 * The pictures of the gallery as listed: the candidates of a batch, or the
 * files of a split, then the next work. Trials belong to their own editor and
 * unfinished batches have nothing to show.
 */
export function artworkStops(batches: ImageBatch[]): ArtworkStop[] {
  return batches
    .filter((batch) => !batch.edit_candidate && !batch.background_candidate)
    .flatMap((batch) => batch.images.map((_, index) => ({ batch, index })))
}

export function artworkNeighbours(
  stops: ArtworkStop[],
  batchId: string,
  index: number,
): { previous?: ArtworkStop; next?: ArtworkStop } {
  const at = stops.findIndex(
    (stop) => stop.batch.id === batchId && stop.index === index,
  )
  return at < 0 ? {} : { previous: stops[at - 1], next: stops[at + 1] }
}
