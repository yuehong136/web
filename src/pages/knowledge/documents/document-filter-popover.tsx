/**
 * 文档筛选器组件
 *
 * 支持递归嵌套的筛选字段，参照 ragflow 的 filter-field.tsx 和 filter-popover.tsx
 */

import {
  useId,
  useState,
  useMemo,
  useCallback,
  type FC,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp, Funnel } from 'lucide-react'
import { Button } from '@/components/ui'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import type { FilterType, FilterCollection, FilterValue } from './types'

// ============================================================================
// FilterField 组件 - 支持递归嵌套
// ============================================================================

interface FilterFieldProps {
  item: FilterType
  parent: FilterType & { field: string }
  level?: number
  value: FilterValue
  onChange: (value: FilterValue) => void
}

const FilterField: FC<FilterFieldProps> = ({
  item,
  parent,
  level = 0,
  value,
  onChange,
}) => {
  const [showAll, setShowAll] = useState(false)
  const checkboxId = useId()

  // 处理 checkbox 变化
  const handleCheckChange = (
    checked: boolean,
    isNestedField = false,
    parentId = '',
  ) => {
    if (isNestedField && parentId) {
      // 嵌套字段（如 metadata.author）
      const fieldName = parent.field
      const currentValue = (value[fieldName] as Record<string, string[]>) || {}
      const currentParentValues = currentValue[parentId] || []

      const newParentValues = checked
        ? [...currentParentValues, item.id.toString()]
        : currentParentValues.filter((v) => v !== item.id.toString())

      const newFieldValue =
        newParentValues.length > 0
          ? { ...currentValue, [parentId]: newParentValues }
          : Object.fromEntries(
              Object.entries(currentValue).filter(([key]) => key !== parentId),
            )

      onChange({
        ...value,
        [fieldName]: Object.keys(newFieldValue).length > 0 ? newFieldValue : {},
      })
    } else {
      // 普通字段（如 type, run）
      const fieldName = parent.field
      const currentValues = (value[fieldName] as string[]) || []

      const newValues = checked
        ? [...currentValues, item.id.toString()]
        : currentValues.filter((v) => v !== item.id.toString())

      onChange({
        ...value,
        [fieldName]: newValues,
      })
    }
  }

  // 检查是否选中
  const isChecked = () => {
    const fieldName = parent.field
    const fieldValue = value[fieldName]

    if (Array.isArray(fieldValue)) {
      return fieldValue.includes(item.id.toString())
    }
    return false
  }

  // 渲染嵌套列表（如 metadata 字段）
  if (item.list) {
    return (
      <div className={`flex flex-col gap-2 ${level > 0 ? 'ml-1' : ''}`}>
        <button
          type="button"
          aria-expanded={showAll}
          disabled={item.list.length === 0}
          className="flex min-w-0 cursor-pointer items-center justify-between gap-space-sm rounded py-space-xs text-left focus-ring transition-colors hover:bg-sunken"
          onClick={() => setShowAll(!showAll)}
        >
          <span className="min-w-0 text-sm [overflow-wrap:anywhere] text-fg-muted">
            {item.label}
          </span>
          <span className="flex shrink-0 items-center gap-space-sm">
            {item.count !== undefined && (
              <span className="text-xs text-fg-subtle tabular-nums">
                {item.count}
              </span>
            )}
            {showAll ? (
              <ChevronUp className="h-3 w-3 text-fg-subtle" />
            ) : (
              <ChevronDown className="h-3 w-3 text-fg-subtle" />
            )}
          </span>
        </button>
        {showAll &&
          item.list?.map((child) => (
            <FilterField
              key={child.id}
              item={child}
              parent={{
                ...item,
                id: item.id,
                field: parent.field,
              }}
              level={level + 1}
              value={value}
              onChange={onChange}
            />
          ))}
      </div>
    )
  }

  // 渲染叶子节点（checkbox）
  const isNestedChild = level > 0
  const parentId = isNestedChild ? parent.id : ''

  // 检查嵌套字段是否选中
  const isNestedChecked = () => {
    if (!isNestedChild) return false
    const fieldName = parent.field
    const fieldValue = value[fieldName]
    if (typeof fieldValue === 'object' && !Array.isArray(fieldValue)) {
      const parentValues = fieldValue[parentId] || []
      return parentValues.includes(item.id.toString())
    }
    return false
  }

  const checked = isNestedChild ? isNestedChecked() : isChecked()

  return (
    <div
      className={`group flex items-center justify-between text-xs ${level > 0 ? 'ml-4' : ''}`}
    >
      <Label
        htmlFor={checkboxId}
        className="-mx-1 flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-xs leading-normal font-normal transition-colors hover:bg-sunken"
      >
        <Checkbox
          id={checkboxId}
          checked={checked}
          onCheckedChange={(c) =>
            handleCheckChange(!!c, isNestedChild, parentId)
          }
          className="shrink-0"
        />
        <span className="min-w-0 [overflow-wrap:anywhere] text-fg select-none">
          {item.label}
        </span>
      </Label>
      {item.count !== undefined && (
        <span className="ml-space-sm shrink-0 text-right text-xs text-fg-subtle tabular-nums">
          {item.count}
        </span>
      )}
    </div>
  )
}

// ============================================================================
// FilterPopover 组件
// ============================================================================

interface FilterPopoverProps {
  /** Names the popover for screen readers, like the button that opens it. */
  label: string
  filters: FilterCollection[]
  value: FilterValue
  onChange: (value: FilterValue) => void
  onOpenChange?: (open: boolean) => void
  /** 筛选器分组配置，key 为组名，value 为该组包含的 field 数组 */
  filterGroup?: Record<string, string[]>
  children?: ReactNode
}

const filterNestedList = (
  list: FilterType[],
  searchTerm: string,
): FilterType[] => {
  if (!searchTerm) return list

  const term = searchTerm.toLowerCase()

  // Matching a field keeps its values. Never turn a field into a leaf,
  // which would serialize a flat array instead of metadata[field].
  return list.flatMap((item) => {
    if (
      item.label.toLowerCase().includes(term) ||
      item.id.toLowerCase().includes(term)
    )
      return [item]
    if (!item.list) return []
    const children = filterNestedList(item.list, term)
    return children.length ? [{ ...item, list: children }] : []
  })
}

export const FilterPopover: FC<FilterPopoverProps> = ({
  label,
  children,
  filters,
  value,
  onChange,
  onOpenChange,
  filterGroup,
}) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [localValue, setLocalValue] = useState<FilterValue>(value)
  const [searchTerms, setSearchTerms] = useState<Record<string, string>>({})

  // 同步外部 value 变化
  const resetInputs0 = [value]
  const [previousInputs0, setPreviousInputs0] = useState<unknown[] | null>(null)
  if (
    previousInputs0 === null ||
    resetInputs0.some(
      (value, index) => !Object.is(value, previousInputs0[index]),
    )
  ) {
    setPreviousInputs0(resetInputs0)

    setLocalValue(value)
  }

  const handleOpenChange = (newOpen: boolean) => {
    onOpenChange?.(newOpen)
    setOpen(newOpen)
    if (newOpen) {
      setLocalValue(value)
      setSearchTerms({})
    }
  }

  const handleSubmit = () => {
    onChange(localValue)
    setOpen(false)
  }

  const handleReset = () => {
    const emptyValue: FilterValue = {}
    filters.forEach((f) => {
      const hasNested = f.list?.some(
        (item) => item.list && item.list.length > 0,
      )
      emptyValue[f.field] = hasNested ? {} : []
    })
    onChange(emptyValue)
    setOpen(false)
  }

  const handleSearchChange = (field: string, keyword: string) => {
    setSearchTerms((prev) => ({
      ...prev,
      [field]: keyword,
    }))
  }

  const getFilteredCollection = useCallback(
    (collection: FilterCollection) => {
      if (!collection.canSearch) return collection

      const searchTerm = searchTerms[collection.field]?.trim()
      if (!searchTerm) return collection

      return {
        ...collection,
        list: filterNestedList(collection.list || [], searchTerm),
      }
    },
    [searchTerms],
  )

  // 计算属于分组的 field 列表
  const groupedFields = useMemo(() => {
    if (!filterGroup) return new Set<string>()
    return Object.values(filterGroup).reduce<Set<string>>((pre, cur) => {
      cur.forEach((item) => pre.add(item))
      return pre
    }, new Set())
  }, [filterGroup])

  // 不属于任何分组的筛选器
  const ungroupedFilters = useMemo(() => {
    return filters
      .filter((f) => !groupedFields.has(f.field))
      .map((item) => getFilteredCollection(item))
  }, [filters, groupedFields, getFilteredCollection])

  const renderCollection = (collection: FilterCollection) => (
    <div key={collection.field} className="flex min-w-0 flex-col gap-space-sm">
      <div className="text-sm font-medium [overflow-wrap:anywhere] text-fg">
        {collection.label}
      </div>
      {collection.canSearch && (
        <Input
          type="search"
          aria-label={collection.label}
          placeholder={t('knowledge.documents.filterSearchPlaceholder', {
            label: collection.label,
          })}
          value={searchTerms[collection.field] || ''}
          onChange={(event) =>
            handleSearchChange(collection.field, event.target.value)
          }
          inputSize="sm"
        />
      )}
      {collection.list.length === 0 ? (
        <output className="text-sm text-fg-muted">
          {t('common.noResults')}
        </output>
      ) : (
        <div className="space-y-space-xs">
          {collection.list.map((item) => (
            <FilterField
              key={item.id}
              item={item}
              parent={{ ...collection, id: collection.field }}
              value={localValue}
              onChange={setLocalValue}
            />
          ))}
        </div>
      )}
    </div>
  )
  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent aria-label={label} className="w-80 p-0" align="end">
        <div className="scrollbar-thin max-h-[60vh] space-y-space-base overflow-y-auto px-space-base py-space-md">
          {/* 渲染分组筛选器 */}
          {filterGroup &&
            Object.entries(filterGroup).map(([groupName, fieldKeys]) => {
              const groupFilters = filters
                .filter((f) => fieldKeys.includes(f.field))
                .map((item) => getFilteredCollection(item))
              if (groupFilters.length === 0) return null

              return (
                <div
                  key={groupName}
                  className="flex flex-col gap-space-md border-b border-line pb-space-base"
                >
                  {/* 组标题 */}
                  <div className="text-sm font-medium text-fg">{groupName}</div>
                  {groupFilters.map(renderCollection)}
                </div>
              )
            })}
          {ungroupedFilters.map(renderCollection)}
        </div>
        <div className="flex justify-end gap-space-sm border-t border-line px-space-base py-space-md">
          <Button variant="outline" size="sm" onClick={handleReset}>
            {t('knowledge.documents.clear')}
          </Button>
          <Button size="sm" onClick={handleSubmit}>
            {t('knowledge.documents.confirm')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

// ============================================================================
// FilterButton 组件 - 封装筛选按钮和徽标
// ============================================================================

interface FilterButtonProps {
  filters: FilterCollection[]
  value: FilterValue
  onChange: (value: FilterValue) => void
  filterCount: number
  filterGroup?: Record<string, string[]>
  onOpenChange?: (open: boolean) => void
}

export const FilterButton: FC<FilterButtonProps> = ({
  filters,
  value,
  onChange,
  filterCount,
  filterGroup,
  onOpenChange,
}) => {
  const { t } = useTranslation()
  return (
    <FilterPopover
      label={t('knowledge.documents.filter')}
      filters={filters}
      value={value}
      onChange={onChange}
      filterGroup={filterGroup}
      onOpenChange={onOpenChange}
    >
      <Button
        variant="outline"
        size="sm"
        className={
          filterCount > 0
            ? 'border-line-focus bg-accent-soft text-line-focus'
            : undefined
        }
      >
        <Funnel className="mr-2 h-4 w-4" />
        {t('knowledge.documents.filter')}
        {filterCount > 0 && (
          <span className="ml-1 inline-flex items-center justify-center rounded-full bg-line-focus px-2 py-1 text-xs leading-none font-bold text-fg-inverse">
            {filterCount}
          </span>
        )}
      </Button>
    </FilterPopover>
  )
}
