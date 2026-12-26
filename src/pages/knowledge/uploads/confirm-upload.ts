export interface UploadedDocument {
  id: string
  name: string
}

/** The service files a second `a.pdf` as `a(1).pdf`. */
const withoutCounter = (name: string) =>
  name.replace(/\s*\(\d+\)(?=(?:\.[^.]*)?$)/, '')

/**
 * The document a one-file request created, or nothing when the answer does
 * not prove it: an HTTP 200 alone never turns a file into an uploaded one.
 */
export function confirmUpload(
  file: Pick<File, 'name'>,
  datasetId: string,
  response: unknown,
): UploadedDocument | undefined {
  if (!Array.isArray(response) || response.length !== 1) return undefined
  const [document] = response as unknown[]
  if (typeof document !== 'object' || document === null) return undefined
  const { id, name, dataset_id } = document as Record<string, unknown>
  if (typeof id !== 'string' || !id || id.trim() !== id) return undefined
  if (typeof name !== 'string') return undefined
  if (dataset_id !== undefined && dataset_id !== datasetId) return undefined
  if (name !== file.name && withoutCounter(name) !== withoutCounter(file.name))
    return undefined
  return { id, name }
}
