import { parse } from 'papaparse'

/** Reserve original names before suffixing duplicates, just like the table parsers. */
function headers(values: string[], structured: boolean): string[] {
  const names = structured
    ? values.map((value, index) => value.trim() || `Column_${index + 1}`)
    : values
  if (
    !values.some((value) => value.trim()) ||
    names.some((name) => !name.trim())
  ) {
    throw new Error('Invalid table headers')
  }
  const reserved = new Set(names)
  const next = new Map<string, number>()
  return names.map((name) => {
    let suffix = next.get(name)
    if (!suffix) {
      next.set(name, 2)
      return name
    }
    while (reserved.has(`${name}_${suffix}`)) suffix++
    const unique = `${name}_${suffix}`
    next.set(name, suffix + 1)
    reserved.add(unique)
    return unique
  })
}

/** Delimiters are fixed by the parser, including for a single-column file. */
function extractDelimitedColumns(
  file: File,
  structured: boolean,
): Promise<string[]> {
  return new Promise((resolve, reject) => {
    let read = false
    parse<string[]>(file, {
      delimiter: /\.tsv$/i.test(file.name) ? '\t' : ',',
      skipEmptyLines: structured ? 'greedy' : false,
      step(result, reader) {
        read = true
        try {
          if (
            result.errors.some(({ code }) => code !== 'UndetectableDelimiter')
          ) {
            throw new Error('Invalid table')
          }
          resolve(headers(result.data, structured))
        } catch (error) {
          reject(error)
        }
        reader.abort()
      },
      complete() {
        if (!read) reject(new Error('Missing table headers'))
      },
      error: reject,
    })
  })
}

export async function extractTableColumns(
  file: File,
  structured = false,
): Promise<string[]> {
  if (/\.(csv|tsv)$/i.test(file.name))
    return extractDelimitedColumns(file, structured)
  if (!/\.xlsx?$/i.test(file.name)) return []
  const { extractExcelColumns } = await import('./excel-column-extract')
  return headers(await extractExcelColumns(file, structured), structured)
}
