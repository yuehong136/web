/**
 * The moment a server date stands for, in epoch milliseconds, or NaN.
 * `create_date` and `update_date` hold a UTC clock time that does not say so.
 */
export function parseServerDate(date?: string | null): number {
  const iso = date?.trim().replace(' ', 'T') ?? ''
  return Date.parse(
    iso && !/(?:z|[+-]\d\d:?\d\d)$/i.test(iso) ? `${iso}Z` : iso,
  )
}
