export interface SharedChunk {
  name: string
  modules: string[]
  priority?: number
  withDependencies?: boolean
}

export const SHARED_CHUNKS: SharedChunk[]
export function sharedChunkGroups(): {
  name: string
  priority: number
  includeDependenciesRecursively: boolean
  test: RegExp
}[]
