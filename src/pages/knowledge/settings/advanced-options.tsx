import {
  useEffect,
  useEffectEvent,
  useId,
  useState,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { get, useFormContext, useFormState, useWatch } from 'react-hook-form'
import { ChevronRight } from 'lucide-react'
import { useDocumentParserFields } from '@/components/forms/parser-field-scope'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { sameContent } from '@/lib/rebase-edits'
import { getDefaultFormValues } from '@/types/knowledge-form'

export interface AdvancedOption {
  /** The form field. */
  name: string
  label: string
  /** The switch without which this option has no effect. */
  when?: string
  /** What to say about a changed value; a number is shown as it is. */
  show?: (value: unknown) => string
  /** Values that are as good as the default, such as the service's own. */
  standard?: readonly unknown[]
}

const DEFAULTS = getDefaultFormValues()

const isDefault = (value: unknown, { name, standard = [] }: AdvancedOption) => {
  const fallback: unknown = get(DEFAULTS, name)
  if (value === undefined || value === null || standard.includes(value))
    return true
  // A number field may hold text, and an empty list stands for none.
  if (typeof fallback === 'number') return Number(value) === fallback
  return sameContent(value, fallback ?? (Array.isArray(value) ? [] : undefined))
}

/** The options that differ from the default, the way they are named in a row. */
function useChanged(options: readonly AdvancedOption[]) {
  const { control } = useFormContext()
  const names = options.flatMap(({ name, when }) => [name, when ?? name])
  const values = useWatch({ control, name: names })
  return options.flatMap((option, index) => {
    const value: unknown = values[index * 2]
    if ((option.when && !values[index * 2 + 1]) || isDefault(value, option))
      return []
    const text =
      option.show?.(value) ?? (typeof value === 'number' ? String(value) : '')
    return [text ? `${option.label} ${text}` : option.label]
  })
}

/**
 * The rarely needed options of a group, closed until asked for. The closed
 * row says what differs from the default. The fields stay in the page: they
 * keep their values, and searching the page opens the row.
 */
export function AdvancedOptions({
  options,
  children,
}: {
  options: readonly AdvancedOption[]
  children: ReactNode
}) {
  // One document's own settings are a short list with nothing to tidy away.
  return useDocumentParserFields() ? (
    children
  ) : (
    <AdvancedDisclosure options={options}>{children}</AdvancedDisclosure>
  )
}

function AdvancedDisclosure({
  options,
  children,
}: {
  options: readonly AdvancedOption[]
  children: ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const changed = useChanged(options)

  // A refused save has to show the field it is about.
  const { control, setFocus } = useFormContext()
  const { errors, submitCount } = useFormState({ control })
  const refused = options.find(({ name }) => get(errors, name))?.name
  const [answered, setAnswered] = useState(submitCount)
  if (submitCount !== answered) {
    setAnswered(submitCount)
    if (refused) setOpen(true)
  }
  const focusRefused = useEffectEvent(() => {
    // The form has put the focus on the first refused field if it could.
    if (
      refused &&
      document.activeElement?.getAttribute('aria-invalid') !== 'true'
    )
      setFocus(refused)
  })
  useEffect(() => {
    if (submitCount) focusRefused()
  }, [submitCount])

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      data-advanced-options=""
      className="rounded-radius-lg border border-line-subtle"
      // The browser checks numbers itself and reports the first bad one. It
      // cannot do so in a closed row, and would refuse to save without a word.
      onInvalidCapture={() => {
        if (!open) flushSync(() => setOpen(true))
      }}
    >
      <CollapsibleTrigger
        type="button"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-changed`}
        className="group flex min-h-[var(--control-height-lg)] w-full items-center gap-space-sm rounded-radius-lg px-space-md py-space-sm text-start focus-ring transition-colors hover:bg-fill-hover"
      >
        <ChevronRight
          aria-hidden="true"
          className="size-icon-sm shrink-0 text-fg-subtle transition-transform duration-(--motion-panel) group-data-panel-open:rotate-90"
        />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-space-sm">
          <span
            id={`${id}-title`}
            className="shrink-0 text-sm font-medium text-fg"
          >
            {t('knowledge.settings.advanced.title')}
          </span>
          <span
            id={`${id}-changed`}
            className="min-w-0 text-xs leading-relaxed wrap-anywhere text-fg-subtle"
          >
            {changed.length
              ? t('knowledge.settings.advanced.changed', {
                  count: changed.length,
                  names: changed.join(t('knowledge.uploads.separator')),
                })
              : t('knowledge.settings.advanced.unchanged')}
          </span>
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent
        hiddenUntilFound
        className="space-y-space-lg px-space-md pt-space-sm pb-space-md"
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
