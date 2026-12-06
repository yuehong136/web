/** Keep JSON's value semantics and array order while sorting plain objects. */
export function serializeJsonForDownload(data: unknown): string {
  const sortedObjects = new WeakMap<object, object>()
  return JSON.stringify(
    data,
    (_key, value: unknown) => {
      if (value === null || typeof value !== 'object' || Array.isArray(value))
        return value
      const prototype = Object.getPrototypeOf(value)
      if (prototype !== Object.prototype && prototype !== null) return value

      const previous = sortedObjects.get(value)
      if (previous) return previous
      const record = value as Record<string, unknown>
      const sorted = Object.fromEntries(
        Object.keys(record)
          .sort()
          .map((key) => [key, record[key]]),
      )
      sortedObjects.set(value, sorted)
      return sorted
    },
    2,
  )
}

export function downloadJsonFile(data: unknown, filename: string): void {
  downloadTextFile(serializeJsonForDownload(data), filename, 'application/json')
}

export function downloadCsvFile(content: string, filename: string): void {
  const blob = new Blob([`\uFEFF${content}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** Saves text as a file, e.g. a `.env` with connection settings. */
export function downloadTextFile(
  content: string,
  filename: string,
  type = 'text/plain',
): void {
  const blob = new Blob([content], { type: `${type};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
