// An editor can display 48 transparent layers and thousands of placements.
// Bound reads per tab across projects. Queries still own caching and cancellation.
const pending = new Set<() => void>()
let active = 0
const parallelism = 4

function drain() {
  while (active < parallelism && pending.size) {
    const first = pending.values().next().value!
    pending.delete(first)
    first()
  }
}

export function readStudioMedia<T>(
  signal: AbortSignal | undefined,
  read: () => Promise<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => {
      pending.delete(start)
      reject(signal?.reason)
    }
    const start = () => {
      signal?.removeEventListener('abort', abort)
      active++
      void Promise.resolve()
        .then(() => {
          signal?.throwIfAborted()
          return read()
        })
        .then(resolve, reject)
        .finally(() => {
          active--
          drain()
        })
    }
    if (signal?.aborted) {
      abort()
      return
    }
    signal?.addEventListener('abort', abort, { once: true })
    pending.add(start)
    // Unmounted consumers can withdraw before acquiring a network slot.
    queueMicrotask(drain)
  })
}
