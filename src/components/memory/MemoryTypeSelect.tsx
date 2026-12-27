import { useMemo, useState } from 'react'
import { selectedMemoryTypes } from './memory-settings-form'
import { useTranslation } from 'react-i18next'
import { Check, Lock, X, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, badgeLook } from '@/components/ui/badge'
import { Command } from '@/components/ui/command'
import {
  MultiValueTrigger,
  type PickerControlProps,
} from '@/components/ui/multi-value-trigger'
import { Popover, PopoverContent } from '@/components/ui/popover'

// 记忆类型使用字符串，与后端保持一致
type MemoryTypeValue = 'raw' | 'semantic' | 'episodic' | 'procedural'

interface MemoryTypeSelectProps extends PickerControlProps {
  value: string[]
  onChange: (value: string[]) => void
}

type MemoryTypeOption = {
  value: MemoryTypeValue
  label: string
  description: string
  required?: boolean
}

// 记忆类型颜色映射 - 使用 Badge variant
const memoryTypeVariants: Record<
  MemoryTypeValue,
  'blue' | 'purple' | 'green' | 'orange'
> = {
  raw: 'blue',
  semantic: 'purple',
  episodic: 'green',
  procedural: 'orange',
}

export function MemoryTypeSelect({
  value: supplied,
  onChange,
  disabled = false,
  ...control
}: MemoryTypeSelectProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const value = selectedMemoryTypes(supplied)

  const memoryTypeOptions = useMemo<MemoryTypeOption[]>(
    () => [
      {
        value: 'raw',
        label: t('memory.filters.raw'),
        description: t('memory.filters.rawDescription'),
        required: true,
      },
      {
        value: 'semantic',
        label: t('memory.filters.semantic'),
        description: t('memory.filters.semanticDescription'),
      },
      {
        value: 'episodic',
        label: t('memory.filters.episodic'),
        description: t('memory.filters.episodicDescription'),
      },
      {
        value: 'procedural',
        label: t('memory.filters.procedural'),
        description: t('memory.filters.proceduralDescription'),
      },
    ],
    [t],
  )

  const required = (type: string) =>
    memoryTypeOptions.some((option) => option.value === type && option.required)
  const options = memoryTypeOptions.map((option) => ({
    ...option,
    disabled: Boolean(option.required),
  }))
  const handleSelect = (type: string) => {
    if (disabled || required(type)) return
    if (value.includes(type)) {
      onChange(value.filter((v) => v !== type))
    } else {
      onChange([...value, type])
    }
  }
  const placeholder = t('memory.filters.selectTypePlaceholder')
  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <MultiValueTrigger
        {...control}
        disabled={disabled}
        placeholder={placeholder}
        onRemove={handleSelect}
        selections={value.map((type) => {
          const option = memoryTypeOptions.find((item) => item.value === type)
          return {
            value: type,
            label: option?.label ?? type,
            locked: option?.required,
            content: option?.required ? (
              <>
                {option.label}
                <Lock aria-hidden className="size-3" />
              </>
            ) : undefined,
            badge: badgeLook(
              option ? memoryTypeVariants[option.value] : 'blue',
            ),
          }
        })}
      />
      <PopoverContent
        aria-label={placeholder}
        className="flex w-[max(var(--anchor-width),23rem)] flex-col overflow-hidden p-0"
        align="start"
      >
        <Command
          groups={[{ id: 'memory', items: options }]}
          input={{ placeholder: t('memory.filters.searchTypePlaceholder') }}
          searchText={(item) =>
            [item.value, item.label, item.description].join(' ')
          }
          actions={
            <>
              {value.some((type) => !required(type)) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange(value.filter(required))}
                >
                  <RotateCcw aria-hidden className="size-icon-xs" />
                  {t('memory.common.clear')}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('common.close')}
                onClick={() => setOpen(false)}
              >
                <X aria-hidden />
              </Button>
            </>
          }
          multiple
          isSelected={(item) => value.includes(item.value)}
          onSelect={(item) => handleSelect(item.value)}
          empty={t('memory.filters.noTypeFound')}
          footer={
            <output className="shrink-0 border-t border-line-subtle px-space-md py-space-sm text-xs text-fg-muted">
              {t('memory.common.selectedCount', { count: value.length })}
            </output>
          }
        >
          {(option) => (
            <>
              <span className="min-w-0 flex-1 space-y-space-2xs py-space-xs">
                <span className="flex items-center gap-space-sm font-medium">
                  {option.label}
                  {option.required && (
                    <Badge variant="outline">
                      {t('memory.filters.required')}
                    </Badge>
                  )}
                </span>
                <span className="block text-xs text-fg-muted">
                  {option.description}
                </span>
              </span>
              {value.includes(option.value) && (
                <Check aria-hidden className="size-icon-sm text-accent-fg" />
              )}
            </>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
