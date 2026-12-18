import type { TenantModel } from '@/api/llm-provider-types'
import type { ImageBatch } from '@/api/image-generations'

// Count Unicode code points like the server, including non-BMP characters.
export function exceedsWanPrompt(provider: string | undefined, prompt: string) {
  return (
    provider === 'Tongyi-Qianwen' &&
    prompt.length > 5000 &&
    Array.from(prompt.trim()).length > 5000
  )
}

export function referenceLimits(
  model?: Pick<TenantModel, 'provider_name' | 'image_generation'>,
) {
  const spec = model?.image_generation
  const max = spec ? Math.min(spec.max_references ?? 16, 16) : 0
  // FLUX counts the selection against its ten input slots.
  const masked = !spec?.mask_encoding
    ? 0
    : model?.provider_name === 'BFL'
      ? Math.min(9, max)
      : max
  return { max, masked }
}

export function billingWarning(
  batch: Pick<ImageBatch, 'error_code' | 'state'>,
) {
  if (batch.error_code === 'delivery_failed') return 'delivery_failed'
  if (batch.state === 'unknown' || batch.error_code === 'outcome_unknown')
    return 'unknown'
  return undefined
}
