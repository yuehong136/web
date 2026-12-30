import { Brain } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ThinkingMode } from '@/api/conversation'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
  COMPOSER_PILL_ON,
} from '@/components/patterns/chat/composer-pill'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

interface ThinkingSelectProps {
  value?: ThinkingMode
  onChange: (value?: ThinkingMode) => void
  variant?: 'composer' | 'field'
  disabled?: boolean
}

export function ThinkingSelect({
  value,
  onChange,
  variant = 'composer',
  disabled,
}: ThinkingSelectProps) {
  const { t } = useTranslation()
  const compact = variant === 'composer'
  const label = t('chat.turnThinking.label')
  const choices = [
    {
      mode: 'inherit',
      text: t('chat.turnThinking.useAppThinking'),
      detail: t('chat.turnThinking.appThinkingHelp'),
    },
    { mode: 'enabled', text: t('chat.turnThinking.on') },
    { mode: 'disabled', text: t('chat.turnThinking.off') },
    {
      mode: 'default',
      text: t('chat.turnThinking.systemThinking'),
      detail: t('chat.turnThinking.systemThinkingHelp'),
    },
  ] as const
  const mode = value ?? 'inherit'
  const selected = choices.find((item) => item.mode === mode)!
  return (
    <Select
      value={mode}
      disabled={disabled}
      onValueChange={(next) => {
        const choice = choices.find((item) => item.mode === next)
        if (choice)
          onChange(choice.mode === 'inherit' ? undefined : choice.mode)
      }}
    >
      <SelectTrigger
        aria-label={label}
        aria-description={selected.text}
        title={compact ? t('chat.turnThinking.nextThinking') : undefined}
        className={
          compact
            ? cn(
                COMPOSER_PILL,
                value === undefined ? COMPOSER_PILL_IDLE : COMPOSER_PILL_ON,
                'min-h-0 w-auto px-space-sm',
              )
            : 'w-full'
        }
      >
        {compact && <Brain aria-hidden />}
        <span
          className={
            compact && value === undefined
              ? 'sr-only sm:not-sr-only'
              : undefined
          }
        >
          {compact && value === undefined ? label : selected.text}
        </span>
      </SelectTrigger>
      <SelectContent className="max-h-[min(22rem,var(--available-height))] w-64 max-w-[calc(100vw-1rem)]">
        <SelectGroup>
          {compact && (
            <SelectLabel>{t('chat.turnThinking.nextThinking')}</SelectLabel>
          )}
          {choices.map((item) => (
            <SelectItem
              key={item.mode}
              value={item.mode}
              aria-label={item.text}
              aria-description={'detail' in item ? item.detail : undefined}
              className="py-space-sm"
            >
              <span className="block">{item.text}</span>
              {'detail' in item && (
                <span className="block text-xs leading-relaxed font-normal whitespace-normal text-fg-muted">
                  {item.detail}
                </span>
              )}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
