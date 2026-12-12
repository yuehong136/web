import type { VariableOptionItem } from '@/components/prompt-editor/types'

type Schema = Record<string, unknown>

function isSchema(value: unknown): value is Schema {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function fieldType(field: Schema) {
  const type =
    typeof field.type === 'string'
      ? field.type
      : field.properties
        ? 'object'
        : 'string'
  if (
    type === 'array' &&
    isSchema(field.items) &&
    typeof field.items.type === 'string'
  ) {
    return `array<${field.items.type}>`
  }
  return type
}

/** Keep paths identical in prompt chips, typed inputs and persisted references. */
export function structuredFields(root: VariableOptionItem, schema: unknown) {
  const fields: VariableOptionItem[] = []
  const ancestors = new Set<Schema>()

  function visit(parent: VariableOptionItem, node: unknown) {
    if (!isSchema(node) || ancestors.has(node)) return
    const properties =
      node.properties ?? (isSchema(node.items) ? node.items.properties : null)
    if (!isSchema(properties)) return
    ancestors.add(node)
    for (const [key, child] of Object.entries(properties)) {
      if (!key || !isSchema(child)) continue
      const option = {
        ...parent,
        value: `${parent.value}.${key}`,
        label: `${parent.label}.${key}`,
        type: fieldType(child),
      }
      fields.push(option)
      visit(option, child)
    }
    ancestors.delete(node)
  }
  visit(root, schema)
  return fields
}
