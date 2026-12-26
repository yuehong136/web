import type { VideoJob } from '@/api/videos'

/**
 * Width divided by height. Kling films that start from a picture take its
 * shape, whatever size was asked for; `frame` is that picture's own ratio, once
 * known. The limits are Kling's.
 */
export function videoRatio(
  {
    provider,
    frame_id,
    size,
  }: Pick<VideoJob, 'provider' | 'frame_id' | 'size'>,
  frame?: number,
) {
  if (provider === 'Kling' && frame_id && frame)
    return Math.min(2.5, Math.max(0.4, frame))
  const [width, height] = size.split('x').map(Number)
  return width / height
}
