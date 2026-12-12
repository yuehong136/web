import type { VariableOptionGroup } from '@/components/prompt-editor/types'
import { structuredFields } from '../../utils/structured-variables'

export type QueryVariableOptionGroup = VariableOptionGroup

export function normalizeVariableReference(value?: string) {
  if (typeof value !== 'string') {
    return ''
  }

  let nextValue = value.trim()

  while (nextValue.startsWith('{') && nextValue.endsWith('}')) {
    nextValue = nextValue.slice(1, -1).trim()
  }

  return nextValue
}

function normalizeVariableType(type?: string) {
  if (!type) {
    return ''
  }

  return type.trim().toLowerCase().replace(/\s+/g, '')
}

function isArrayLikeType(type: string) {
  return type === 'array' || type.startsWith('array<')
}

export function isQueryVariableTypeMatch(
  candidateType: string | undefined,
  filters: string[] = [],
) {
  if (!filters.length) {
    return true
  }

  const normalizedCandidate = normalizeVariableType(candidateType)

  return filters.some((filterType) => {
    const normalizedFilter = normalizeVariableType(filterType)

    if (!normalizedFilter) {
      return true
    }

    if (normalizedCandidate === normalizedFilter) {
      return true
    }

    if (normalizedFilter === 'file' && normalizedCandidate === 'array<file>') {
      return true
    }

    if (
      isArrayLikeType(normalizedCandidate) &&
      isArrayLikeType(normalizedFilter)
    ) {
      return (
        normalizedFilter === 'array' ||
        normalizedCandidate === 'array' ||
        normalizedCandidate.startsWith(normalizedFilter) ||
        normalizedFilter.startsWith(normalizedCandidate)
      )
    }

    return false
  })
}

/** Expand first so a typed field can pick a valid leaf without selecting its object. */
export function filterQueryVariableOptionGroupsByTypes(
  groups: QueryVariableOptionGroup[],
  filters: string[] = [],
  schemas: ReadonlyMap<string, unknown> = new Map(),
) {
  return groups
    .map((group) => {
      const options = group.options.flatMap((option) => {
        const { children, ...parent } = option
        if (children?.length) {
          return children.map((child) => ({
            ...parent,
            ...child,
            label: `${option.label}.${child.label}`,
          }))
        }
        const schema = schemas.get(option.value)
        return schema ? [option, ...structuredFields(option, schema)] : [option]
      })
      return {
        ...group,
        options: options.filter((option) =>
          isQueryVariableTypeMatch(option.type, filters),
        ),
      }
    })
    .filter((group) => group.options.length > 0)
}

export function flattenQueryVariableOptions(
  groups: QueryVariableOptionGroup[],
) {
  return groups.flatMap((group) =>
    group.options.map((option) => ({
      ...option,
      groupLabel: group.title || group.label,
    })),
  )
}

export function findQueryVariableOption(
  groups: QueryVariableOptionGroup[],
  value?: string,
) {
  const normalizedValue = normalizeVariableReference(value)

  return flattenQueryVariableOptions(groups).find(
    (option) => option.value === normalizedValue,
  )
}

export function getQueryVariableDisplayLabel(
  groups: QueryVariableOptionGroup[],
  value?: string,
) {
  const option = findQueryVariableOption(groups, value)

  if (!option) {
    return normalizeVariableReference(value)
  }

  const groupLabel =
    typeof option.groupLabel === 'string'
      ? option.groupLabel
      : option.value.split('@')[0]

  return `${groupLabel}.${option.label}`
}
