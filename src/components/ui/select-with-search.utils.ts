import { isValidElement, type ReactNode } from 'react'
import type { CommandEntry } from './command'

function flattenReactNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }

  if (Array.isArray(node)) {
    return node.map(flattenReactNodeText).join(' ')
  }

  if (isValidElement(node)) {
    const { children } = node.props as { children?: ReactNode }
    return flattenReactNodeText(children)
  }

  return ''
}

export function buildOptionSearchKeywords(
  label: ReactNode,
  extras: Array<string | undefined> = [],
): string[] {
  const keywords = [flattenReactNodeText(label), ...extras]
    .map((item) => item?.trim())
    .filter(Boolean) as string[]

  return Array.from(new Set(keywords))
}

export interface SelectOption extends CommandEntry {
  label: ReactNode
  icon?: ReactNode
  description?: ReactNode
  keywords?: string[]
}

export interface SelectOptionGroup extends Omit<SelectOption, 'value'> {
  value?: string
  options?: SelectOption[]
}

export function getSelectOptions(group: SelectOptionGroup): SelectOption[] {
  if (group.options) return group.options
  return group.value !== undefined ? [{ ...group, value: group.value }] : []
}

export function buildSearchGroups(options: SelectOptionGroup[]) {
  const groups: Array<{
    id: string
    heading?: ReactNode
    items: (SelectOption & { searchText: string })[]
  }> = []
  for (const group of options) {
    const grouped = Boolean(group.options?.length)
    const heading = grouped ? group.label : undefined
    const items = getSelectOptions(group).map((option) => ({
      ...option,
      disabled: group.disabled || option.disabled,
      searchText: buildOptionSearchKeywords(option.label, [
        option.value,
        flattenReactNodeText(heading),
        ...(option.keywords ?? []),
      ]).join(' '),
    }))
    if (!items.length) continue
    const last = groups.at(-1)
    if (!grouped && last && last.heading === undefined)
      last.items.push(...items)
    else groups.push({ id: items[0].value, heading, items })
  }
  return groups
}
