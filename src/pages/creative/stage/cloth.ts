import { useQueries } from '@tanstack/react-query'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { creative } from '@/api/creative'
import type { PerformanceTake } from '@/api/creative-performance'
import type { Space } from '@/pages/creative/media'

// Millimetres of the flat sheet, not pixels. Only the ratio matters here.
export type Sheet = readonly [width: number, height: number]
export type Pictures = ReadonlyMap<string, ImageBitmap>

export function sheetOf(value: unknown): Sheet | undefined {
  const size =
    value && typeof value === 'object' && 'size' in value ? value.size : null
  if (!Array.isArray(size) || size.length !== 2) return
  const [w, h] = size as unknown[]
  if (!Number.isInteger(w) || !Number.isInteger(h)) return
  const sheet = [Number(w), Number(h)] as const
  if (Math.min(...sheet) < 1 || Math.max(...sheet) > 3 * Math.min(...sheet))
    return
  return sheet
}

// The render service crops with the same whole-pixel rule. Keep both in step.
export function crop(width: number, height: number, [across, down]: Sheet) {
  const wide = width * down > height * across
  const w = wide
    ? Math.max(1, Math.floor((2 * height * across + down) / (2 * down)))
    : width
  const h = wide
    ? height
    : Math.max(1, Math.floor((2 * width * down + across) / (2 * across)))
  const x = Math.floor((width - w) / 2),
    y = Math.floor((height - h) / 2)
  return { x, y, w, h }
}

export function cutCloth(picture: ImageBitmap, sheet: Sheet) {
  const { x, y, w, h } = crop(picture.width, picture.height, sheet)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  if (!g) throw new Error('no_preview')
  // Clear areas become white. Fabric in a shot is always opaque.
  g.fillStyle = '#fff'
  g.fillRect(0, 0, w, h)
  g.drawImage(picture, x, y, w, h, 0, 0, w, h)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 4
  return texture
}

export function picturesOf(takes: (PerformanceTake | null | undefined)[]) {
  const ids = takes.flatMap(
    (take) => take?.look.surfaces?.map((s) => s.image) ?? [],
  )
  return Array.from(new Set(ids)).sort()
}

// Same private bytes as the project library. A reset of an asset's bytes also resets its cloth.
export function usePictures(space: Space, ids: string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: [
        'creative',
        space.owner,
        'bytes',
        space.pid,
        id,
        'cloth',
        ...(space.sharedBranch ? [space.sharedBranch] : []),
      ],
      queryFn: async ({ signal }: { signal: AbortSignal }) => ({
        id,
        picture: await createImageBitmap(
          await creative.content(
            space.pid,
            id,
            'proxy',
            signal,
            space.sharedBranch,
          ),
        ),
      }),
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      gcTime: space.sharedBranch ? 0 : 30000,
      structuralSharing: false,
    })),
    combine: (rows) => ({
      pictures: new Map(
        rows.flatMap(({ data }) =>
          data ? [[data.id, data.picture] as const] : [],
        ),
      ) as Pictures,
      lost: ids.filter((_, i) => rows[i]?.isError),
    }),
  })
}
