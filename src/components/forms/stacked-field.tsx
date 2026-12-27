import type { ReactElement, ReactNode } from 'react'
import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Switch } from '@/components/ui/switch'

export interface FieldHelpProps {
  /** The field's name, so that "learn more" says about what. */
  label: string
  /** One short line, only where the name is not enough. */
  hint?: ReactNode
  /** The long explanation, opened on request. */
  details?: ReactNode
}

/** The help under a field: a short line, and the rest when it is asked for. */
export function FieldHelp({ label, hint, details }: FieldHelpProps) {
  const { t } = useTranslation()
  if (!hint && !details) return null
  const line = hint ? (
    <FormDescription className="inline text-xs leading-relaxed">
      {hint}
    </FormDescription>
  ) : null
  if (!details) return <div className="leading-none">{line}</div>
  return (
    <Collapsible>
      {line}{' '}
      <CollapsibleTrigger
        type="button"
        aria-label={t('knowledge.settings.help.moreAbout', { field: label })}
        className="group inline-flex items-center gap-space-2xs rounded-radius-sm text-xs leading-relaxed text-fg-muted focus-ring transition-colors hover:text-fg"
      >
        {t('knowledge.settings.help.more')}
        <ChevronDown
          aria-hidden="true"
          className="size-3 transition-transform duration-(--motion-panel) group-data-panel-open:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-space-xs pt-space-xs text-xs leading-relaxed whitespace-pre-line text-fg-muted">
        {details}
      </CollapsibleContent>
    </Collapsible>
  )
}

/** The name above a control, of one that has no `<label>` to be named by too. */
export const stackedLabelClass = 'block w-fit text-sm font-medium text-fg'

/**
 * One field of a settings column, inside a `FormField`: its name above the
 * control and its help below.
 */
export function StackedField({
  label,
  hint,
  details,
  required,
  className,
  children,
}: FieldHelpProps & {
  required?: boolean
  className?: string
  /** The control itself; it gets the field's id and state. */
  children: ReactElement
}) {
  return (
    <FormItem className={cn('space-y-space-sm', className)}>
      <FormLabel required={required} className={stackedLabelClass}>
        {label}
      </FormLabel>
      <FormControl>{children}</FormControl>
      <FieldHelp label={label} hint={hint} details={details} />
      <FormMessage />
    </FormItem>
  )
}

/** A setting that is on or off, in one row with its name. */
export function SwitchField({
  name,
  label,
  hint,
  details,
  fallback = false,
  onChange,
  action,
}: FieldHelpProps & {
  name: string
  /** Shown while the form holds no value yet. */
  fallback?: boolean
  onChange?: (checked: boolean) => void
  /** Another control in the same row, before the switch. */
  action?: ReactNode
}) {
  const form = useFormContext()
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="space-y-space-2xs">
          <div className="flex min-h-[var(--control-height-sm)] items-center justify-between gap-space-md">
            <FormLabel className={stackedLabelClass}>{label}</FormLabel>
            <div className="flex shrink-0 items-center gap-space-sm">
              {action}
              <FormControl>
                <Switch
                  checked={field.value ?? fallback}
                  onCheckedChange={(checked) => {
                    onChange?.(checked)
                    field.onChange(checked)
                  }}
                />
              </FormControl>
            </div>
          </div>
          <FieldHelp label={label} hint={hint} details={details} />
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
