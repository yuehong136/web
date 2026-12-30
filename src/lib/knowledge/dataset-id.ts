/** The server normalizes UUIDs before duplicate and access checks. */
export function datasetSelectionId(id: string): string {
  const trimmed = id.trim()
  return /^[0-9a-f]{32}$|^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(
    trimmed,
  )
    ? trimmed.toLowerCase().replaceAll('-', '')
    : trimmed
}
