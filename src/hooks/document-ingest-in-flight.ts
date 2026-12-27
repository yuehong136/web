import type { QueryClient } from '@tanstack/react-query'
import type { DocumentOperationRequest } from '@/api/knowledge-document-ingest'

interface InFlight {
  isCurrent: () => boolean
  promise: Promise<void>
}

const pending = new WeakMap<QueryClient, Map<string, InFlight>>()

/** Only an identical operation still awaiting acknowledgement shares a send.
 * Keep the first caller's order on the wire and every caller's order in its UI.
 */
export function shareDocumentIngest(
  client: QueryClient,
  request: DocumentOperationRequest,
  isCurrent: () => boolean,
  send: () => Promise<void>,
): Promise<void> {
  if (!isCurrent()) throw new DOMException('Aborted', 'AbortError')
  const { datasetId, docIds, run, reparseOptions: options } = request
  const key = JSON.stringify([
    datasetId,
    [...docIds].sort(),
    run,
    options ? [options.deleteChunks, options.applyMetadataSettings] : null,
  ])
  let operations = pending.get(client)
  if (!operations) {
    operations = new Map()
    pending.set(client, operations)
  }
  const existing = operations.get(key)
  if (existing?.isCurrent()) return existing.promise
  const promise = send()
  operations.set(key, { isCurrent, promise })
  const release = () => {
    if (operations.get(key)?.promise === promise) operations.delete(key)
  }
  void promise.then(release, release)
  return promise
}
