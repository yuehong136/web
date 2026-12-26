import { Telescope } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { RetrievalDepth } from '@/api/conversation'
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

interface RetrievalDepthSelectProps {
  value?: RetrievalDepth
  onChange: (value?: RetrievalDepth) => void
  disabled?: boolean
}

export function RetrievalDepthSelect({
  value,
  onChange,
  disabled,
}: RetrievalDepthSelectProps) {
  const { t } = useTranslation()
  const choices = [
    { depth: undefined, label: t('chat.retrievalDepth.inherit') },
    { depth: 0, label: t('chat.retrievalDepth.off') },
    { depth: 1, label: t('chat.retrievalDepth.low') },
    { depth: 2, label: t('chat.retrievalDepth.medium') },
    { depth: 3, label: t('chat.retrievalDepth.high') },
    { depth: 4, label: t('chat.retrievalDepth.highest') },
  ] as const
  const id = (depth?: RetrievalDepth) =>
    depth === undefined ? 'inherit' : String(depth)
  const selected = choices.find((choice) => choice.depth === value)!
  return (
    <Select
      value={id(value)}
      disabled={disabled}
      onValueChange={(next) => {
        const choice = choices.find(({ depth }) => id(depth) === next)
        if (choice) onChange(choice.depth)
      }}
    >
      <SelectTrigger
        aria-label={t('chat.retrievalDepth.label')}
        aria-description={selected.label}
        title={t('chat.retrievalDepth.hint')}
        className={cn(
          COMPOSER_PILL,
          value === undefined ? COMPOSER_PILL_IDLE : COMPOSER_PILL_ON,
          'min-h-0 w-auto px-space-sm',
        )}
      >
        <Telescope aria-hidden />
        {value === undefined ? t('chat.retrievalDepth.label') : selected.label}
      </SelectTrigger>
      <SelectContent className="w-44">
        <SelectGroup>
          <SelectLabel className="pt-space-2xs">
            {t('chat.retrievalDepth.next')}
          </SelectLabel>
          {choices.map(({ depth, label }) => (
            <SelectItem key={id(depth)} value={id(depth)}>
              {label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
