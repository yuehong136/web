/** These ingestion operators define a fixed unit and accept no tuning parameters. */
export const FixedChunker = {
  OneChunker: 'OneChunker',
  TableChunker: 'TableChunker',
  PresentationChunker: 'PresentationChunker',
  QAChunker: 'QAChunker',
  TagChunker: 'TagChunker',
} as const
export const fixedChunkers = Object.values(FixedChunker)
export const fixedChunkerForm = {
  outputs: { chunks: { type: 'Array<Object>', value: [] } },
}
export function forFixedChunkers<T>(value: T) {
  return Object.fromEntries(
    fixedChunkers.map((name) => [name, value]),
  ) as Record<keyof typeof FixedChunker, T>
}
