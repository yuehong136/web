import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { FillField } from './merge-ai-fields'

const ENTER =
  'animate-in fade-in-0 duration-(--motion-menu) ease-(--ease-out) motion-reduce:animate-none'

interface FieldRowProps {
  name: string
  field: FillField
  onChange: (value: string) => void
  onTake: () => void
  onDismiss: () => void
  onActiveChange: (active: boolean) => void
}

/** One placeholder: its value, who wrote it, and what AI would put instead. */
export function FieldRow({
  name,
  field,
  onChange,
  onTake,
  onDismiss,
  onActiveChange,
}: FieldRowProps) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const id = `placeholder-${name}`
  const notes = [
    field.ai && `${id}-ai`,
    field.suggestion !== undefined && `${id}-suggestion`,
  ].filter(Boolean)
  // The buttons leave with the suggestion; focus goes on in the field.
  const settle = (action: () => void) => () => {
    action()
    input.current?.focus()
  }

  return (
    <div className="flex min-w-0 flex-col gap-space-xs">
      <div className="flex items-center gap-space-xs">
        <Label htmlFor={id} className="truncate">
          {name}
        </Label>
        {field.ai ? (
          <span
            id={`${id}-ai`}
            className={`inline-flex shrink-0 items-center gap-space-2xs text-xs text-ai-fg ${ENTER}`}
          >
            <Sparkles className="size-icon-xs" aria-hidden="true" />
            {t('aiTools.autoFill.fill.byAI')}
          </span>
        ) : null}
      </div>
      <Input
        ref={input}
        id={id}
        value={field.value}
        aria-describedby={notes.join(' ') || undefined}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => onActiveChange(true)}
        onBlur={() => onActiveChange(false)}
      />
      {field.suggestion !== undefined ? (
        <div
          className={`flex items-start gap-space-2xs rounded-radius-md bg-ai-soft py-space-2xs pr-space-2xs pl-space-sm text-sm ${ENTER}`}
        >
          <p
            id={`${id}-suggestion`}
            className="min-w-0 flex-1 py-space-2xs wrap-anywhere text-fg"
          >
            <span className="block text-xs text-ai-fg">
              {t('aiTools.autoFill.fill.suggestion')}
            </span>{' '}
            {field.suggestion}
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('aiTools.autoFill.fill.takeSuggestion', { name })}
            onClick={settle(onTake)}
          >
            {t('aiTools.autoFill.fill.take')}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('aiTools.autoFill.fill.dismissSuggestion', { name })}
            onClick={settle(onDismiss)}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </div>
  )
}
