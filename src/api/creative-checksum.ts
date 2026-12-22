export async function matchesChecksum(blob: Blob, expected: string) {
  const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return (
    Array.from(new Uint8Array(bytes), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join('') === expected
  )
}
