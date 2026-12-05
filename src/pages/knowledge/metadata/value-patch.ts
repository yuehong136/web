import { v4 as uuid } from 'uuid'
import type {
  MetadataDeleteOperation,
  MetadataTableData,
  MetadataUpdateOperation,
} from '@/types/metadata'
import { metadataNumbers } from '@/lib/metadata-config'

/** The API performs matches in order, followed by deletions, in a single write. */
export function buildValuePatch(
  original: MetadataTableData[],
  draft: MetadataTableData[],
) {
  const updates: MetadataUpdateOperation[] = []
  const deletes: MetadataDeleteOperation[] = []
  const fields = new Map(original.map((row) => [row.field, row]))
  for (const row of draft) {
    const key = row.field
    const before = fields.get(key)?.values ?? []
    fields.delete(key)
    const origins = row.originalValues ?? row.values
    const replacements = new Map<string, string | number>()
    const additions: (string | number)[] = []
    const removed = new Set(before)
    for (const [index, value] of row.values.entries()) {
      const from = origins[index]
      if (from != null) removed.delete(from)
      if (from === value) continue
      const next =
        row.valueType === 'number' ? metadataNumbers([value])[0]! : value
      if (from == null) additions.push(next)
      else replacements.set(from, next)
    }

    // A value can move into another edited/deleted value's old slot. Reserve
    // those old matches before replacing them so separate documents stay separate.
    const targets = new Set(
      [...replacements.values(), ...additions].map(String),
    )
    const reserved = new Map<string, string>()
    for (const old of [...replacements.keys(), ...removed]) {
      if (!targets.has(old)) continue
      const temporary = uuid()
      updates.push({ key, match: old, value: temporary })
      reserved.set(old, temporary)
    }
    for (const [from, value] of replacements)
      updates.push({ key, match: reserved.get(from) ?? from, value })
    for (const from of removed)
      deletes.push({ key, value: reserved.get(from) ?? from })
    if (additions.length)
      updates.push({
        key,
        match: '',
        value:
          additions.length === 1 && row.valueType !== 'list'
            ? additions[0]!
            : additions,
      })
  }
  for (const key of fields.keys()) deletes.push({ key })
  return { updates, deletes }
}
