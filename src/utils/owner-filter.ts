/** The Agent and dataset APIs can also return the caller's own records.
 * Apply the exact selection to the authorized result before counting and paging.
 */
export function ownerPage<T extends { tenant_id?: string }>(
  rows: T[],
  total: number,
  owners: string[],
  page: number,
  pageSize: number,
) {
  if (!owners.length) return { rows, total }
  const ids = new Set(owners)
  const matches = rows.filter((row) => row.tenant_id && ids.has(row.tenant_id))
  return {
    rows: matches.slice((page - 1) * pageSize, page * pageSize),
    total: matches.length,
  }
}
