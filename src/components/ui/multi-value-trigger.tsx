import { ChevronDown, X } from 'lucide-react'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Badge } from './badge'
import { Button } from './button'
import { InputGroupButton } from './input-group'
import { PopoverTrigger } from './popover'

export type PickerControlProps = Pick<
  ComponentProps<'button'>,
  | 'id'
  | 'ref'
  | 'aria-describedby'
  | 'aria-invalid'
  | 'aria-required'
  | 'aria-label'
  | 'disabled'
  | 'className'
  | 'onBlur'
>

/** Open the searchable dialog from a select-only combobox. The trigger's
 * native click path owns focus transfer and the disabled state. */
export function PickerTrigger({
  children,
  inputGroup,
  ...props
}: PickerControlProps & { children: ReactNode; inputGroup?: boolean }) {
  const Trigger = inputGroup ? InputGroupButton : Button
  return (
    <PopoverTrigger asChild>
      {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Select-only combobox with a dialog popup. A datalist would allow free text. */}
      <Trigger
        {...props}
        type="button"
        variant="outline"
        role="combobox"
        onKeyDown={(event) => {
          if (
            (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') ||
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.currentTarget.getAttribute('aria-expanded') === 'true'
          )
            return
          event.preventDefault()
          event.currentTarget.click()
        }}
      >
        {children}
      </Trigger>
    </PopoverTrigger>
  )
}

interface Selection {
  value: string
  label: string
  content?: ReactNode
  locked?: boolean
  badge?: Pick<ComponentProps<typeof Badge>, 'tone' | 'identity' | 'className'>
}

interface MultiValueTriggerProps extends PickerControlProps {
  selections: Selection[]
  placeholder: string
  maxDisplayItems?: number
  onRemove: (value: string) => void
  onClear?: () => void
}

/** The trigger and chip actions share a grid cell, never a button ancestor. */
export function MultiValueTrigger({
  selections,
  placeholder,
  maxDisplayItems = selections.length,
  onRemove,
  onClear,
  disabled,
  className,
  id,
  ...props
}: MultiValueTriggerProps) {
  const { t } = useTranslation()
  const fallback = useId()
  const controlId = id ?? fallback
  const clearable = onClear && selections.length > 0
  const focusTrigger = () => document.getElementById(controlId)?.focus()
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
      <PickerTrigger
        {...props}
        id={controlId}
        disabled={disabled}
        className={cn(
          'col-start-1 row-start-1 h-full w-full min-w-0 justify-between font-normal aria-expanded:border-line-focus',
          className,
        )}
      >
        {selections.length ? (
          <span className="sr-only">
            {selections.map(({ label }) => label).join(', ')}
          </span>
        ) : (
          <span className="truncate text-fg-subtle">{placeholder}</span>
        )}
        <ChevronDown
          aria-hidden
          className="ml-auto size-icon-sm text-fg-subtle"
        />
      </PickerTrigger>
      {selections.length > 0 && (
        <div
          className={cn(
            'pointer-events-none relative col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-space-xs py-space-xs pr-9 pl-space-sm',
            disabled && 'opacity-50',
            clearable && 'pr-16',
          )}
        >
          {selections.slice(0, maxDisplayItems).map((item) => (
            <Badge
              key={item.value}
              {...item.badge}
              className={cn('min-w-0', item.badge?.className)}
            >
              <span
                className="flex min-w-0 items-center gap-space-xs"
                aria-hidden
              >
                {item.content ?? <span className="truncate">{item.label}</span>}
              </span>
              {!item.locked && (
                <button
                  type="button"
                  aria-label={`${t('common.remove')} ${item.label}`}
                  disabled={disabled}
                  className="pointer-events-auto -my-1 -mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-radius-sm focus-ring hover:bg-fill-pressed"
                  onClick={() => {
                    focusTrigger()
                    onRemove(item.value)
                  }}
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              )}
            </Badge>
          ))}
          {selections.length > maxDisplayItems && (
            <Badge>+{selections.length - maxDisplayItems}</Badge>
          )}
          {clearable && (
            <button
              type="button"
              aria-label={t('common.clear')}
              disabled={disabled}
              className="pointer-events-auto absolute top-1/2 right-8 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-radius-sm text-fg-muted focus-ring hover:bg-fill-pressed hover:text-fg"
              onClick={() => {
                focusTrigger()
                onClear()
              }}
            >
              <X aria-hidden className="size-icon-sm" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
