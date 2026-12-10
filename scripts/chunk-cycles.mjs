/**
 * Static import cycles between the chunks of a build, read from Vite's
 * manifest. Chunks that import each other run in an order no one chose: the
 * one reached first runs its imports before its own body, so what the other
 * takes from it is still undefined. CommonJS holders and base classes then
 * fail when the chunk loads ("x is not a function", "Class extends value
 * undefined"), and only in a production build.
 */

/** Groups of manifest keys whose chunks import each other, largest first. */
export function findStaticImportCycles(manifest) {
  // Tarjan's strongly connected components, without recursion: the import
  // chain of a build is long enough to matter.
  const order = new Map()
  const low = new Map()
  const onStack = new Set()
  const stack = []
  const cycles = []
  let next = 0
  const importsOf = (key) =>
    (manifest[key]?.imports ?? []).filter((dependency) => manifest[dependency])

  for (const root of Object.keys(manifest)) {
    if (order.has(root)) continue
    const work = [{ key: root, imports: importsOf(root), at: 0 }]
    order.set(root, next)
    low.set(root, next++)
    stack.push(root)
    onStack.add(root)
    while (work.length) {
      const frame = work.at(-1)
      if (frame.at < frame.imports.length) {
        const dependency = frame.imports[frame.at++]
        if (!order.has(dependency)) {
          order.set(dependency, next)
          low.set(dependency, next++)
          stack.push(dependency)
          onStack.add(dependency)
          work.push({ key: dependency, imports: importsOf(dependency), at: 0 })
        } else if (onStack.has(dependency)) {
          low.set(
            frame.key,
            Math.min(low.get(frame.key), order.get(dependency)),
          )
        }
        continue
      }
      work.pop()
      const parent = work.at(-1)
      if (parent)
        low.set(parent.key, Math.min(low.get(parent.key), low.get(frame.key)))
      if (low.get(frame.key) !== order.get(frame.key)) continue
      const group = []
      let key
      do {
        key = stack.pop()
        onStack.delete(key)
        group.push(key)
      } while (key !== frame.key)
      // A chunk that imports itself does not happen; one chunk is no cycle.
      if (group.length > 1) cycles.push(group.sort())
    }
  }
  return cycles.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]))
}
