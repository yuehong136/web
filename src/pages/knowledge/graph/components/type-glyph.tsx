import type { TypeLook, TypeShape } from './graph-node-colors'

const PATHS: Record<TypeShape, string> = {
  circle: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Z',
  diamond: 'M8 1 15 8 8 15 1 8Z',
  rect: 'M2.5 2.5h11v11h-11Z',
  hexagon: 'M4.5 2h7L15 8l-3.5 6h-7L1 8Z',
  triangle: 'M8 1.5 15 14H1Z',
  star: 'm8 .8 2.1 4.9 5.3.5-4 3.5 1.2 5.2L8 12.2l-4.6 2.7 1.2-5.2-4-3.5 5.3-.5Z',
}

interface TypeGlyphProps {
  look: TypeLook | undefined
  /** Drawn as an outline, for a type that is not shown. */
  hollow?: boolean
}

/** The mark that nodes of a type have in the graph. The name goes next to it. */
export function TypeGlyph({ look, hollow }: TypeGlyphProps) {
  if (!look) return null
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-3 shrink-0 overflow-visible"
      fill={hollow ? 'none' : look.color}
      stroke={look.color}
      strokeWidth={hollow ? 1.5 : 0}
    >
      <path d={PATHS[look.shape]} />
    </svg>
  )
}
