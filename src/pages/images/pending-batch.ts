import { isImagePending, type ImageBatch } from '@/api/image-generations'
import { billingWarning } from '@/components/image-editor/image-limits'

/**
 * Whether the gallery keeps the places of a batch that is being drawn. Trials
 * and splits do not end as plain pictures, and a batch whose outcome or bill is
 * unclear must not look as if it were still being drawn.
 */
export function reservesTiles(batch: ImageBatch) {
  return (
    isImagePending(batch) &&
    !batch.edit_candidate &&
    !batch.background_candidate &&
    batch.params.layer_decomposition !== true &&
    !billingWarning(batch)
  )
}

/** The number of pictures asked for. Providers draw one unless told otherwise. */
export function tileCount(batch: ImageBatch) {
  const count = Number(batch.params.n)
  return Number.isInteger(count) ? Math.min(16, Math.max(1, count)) : 1
}

/**
 * Width divided by height, when the request says so: exact pixels, a size like
 * 1536x1024 or 1280*720, or a ratio like 16:9. Undefined for "auto", "2K" and
 * the like.
 */
export function requestedRatio({ params }: Pick<ImageBatch, 'params'>) {
  const options = [
    `${params.width}x${params.height}`,
    params.size,
    params.aspect_ratio,
  ]
  for (const option of options) {
    const match = /^(\d+(?:\.\d+)?)\s*[x×*:]\s*(\d+(?:\.\d+)?)$/i.exec(
      typeof option === 'string' ? option.trim() : '',
    )
    const ratio = match ? Number(match[1]) / Number(match[2]) : 0
    if (ratio > 0 && Number.isFinite(ratio)) return ratio
  }
  return undefined
}
