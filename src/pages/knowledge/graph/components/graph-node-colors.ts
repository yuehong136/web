import type { AppearancePreset } from '@/themes'
import {
  getCategoricalPalette,
  getTokenValue,
  type ThemeMode,
} from '@/lib/design-tokens'

/** G6 node types that stay recognisable at the size of a dot. */
const SHAPES = [
  'circle',
  'diamond',
  'rect',
  'hexagon',
  'triangle',
  'star',
] as const

export type TypeShape = (typeof SHAPES)[number]

export interface TypeLook {
  color: string
  shape: TypeShape
}

const channels = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))

const mix = (from: string, to: string, amount: number) => {
  const target = channels(to)
  return `#${channels(from)
    .map((value, i) => Math.round(value + (target[i] - value) * amount))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`
}

/**
 * A colour and a shape for each type, in the given order, so the first types
 * get the colours that are easiest to tell apart. The palette has ten; after
 * that it starts over, each round nearer to the text colour. No two types
 * share a colour, and the shape says the same without one.
 */
export function buildTypeLooks(
  types: readonly string[],
  theme: ThemeMode,
  preset?: AppearancePreset,
): ReadonlyMap<string, TypeLook> {
  const palette = getCategoricalPalette(theme, undefined, preset)
  const text = getTokenValue('fg', theme, preset)
  const rounds = Math.ceil(types.length / palette.length)
  return new Map(
    types.map((type, i) => {
      const round = Math.floor(i / palette.length)
      const color = palette[i % palette.length]
      return [
        type,
        {
          color: round ? mix(color, text, (round / rounds) * 0.8) : color,
          shape: SHAPES[i % SHAPES.length],
        },
      ]
    }),
  )
}
