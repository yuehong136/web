import { Pin, Telescope } from 'lucide-react'
import { useContext } from 'react'
import { DepthPreference } from '@/lib/chat/retrieval-depth'
import { toast } from '@/lib/toast'
import { Tooltip } from '@/components/ui/tooltip'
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
  const preference = useContext(DepthPreference)
  // Editing an older queued question can restore a different depth. Its
  // snapshot stays a one-turn override until the user explicitly pins it.
  const pinned =
    preference?.value !== undefined && preference.value === (value ?? null)
  const pinLabel = t(
    pinned ? 'chat.retrievalDepth.unpin' : 'chat.retrievalDepth.pin',
  )
  const save = (depth?: RetrievalDepth | null) => {
    if (preference && !preference.save(depth))
      toast.error(t('chat.retrievalDepth.storageError'))
  }
  const choices = [
    {
      depth: undefined,
      label: t('chat.retrievalDepth.inherit'),
      description: t('chat.retrievalDepth.inheritHelp'),
    },
    {
      depth: 0,
      label: t('chat.retrievalDepth.off'),
      description: t('chat.retrievalDepth.offHelp'),
    },
    {
      depth: 1,
      label: t('chat.retrievalDepth.low'),
      description: t('chat.retrievalDepth.lowHelp'),
    },
    {
      depth: 2,
      label: t('chat.retrievalDepth.medium'),
      description: t('chat.retrievalDepth.mediumHelp'),
    },
    {
      depth: 3,
      label: t('chat.retrievalDepth.high'),
      description: t('chat.retrievalDepth.highHelp'),
    },
    {
      depth: 4,
      label: t('chat.retrievalDepth.highest'),
      description: t('chat.retrievalDepth.highestHelp'),
    },
  ] as const
  const id = (depth?: RetrievalDepth) =>
    depth === undefined ? 'inherit' : String(depth)
  const selected = choices.find((choice) => choice.depth === value)!
  const picker = (
    <Select
      value={id(value)}
      disabled={disabled}
      onValueChange={(next) => {
        const choice = choices.find(({ depth }) => id(depth) === next)
        if (!choice) return
        if (pinned) save(choice.depth ?? null)
        onChange(choice.depth)
      }}
    >
      <SelectTrigger
        aria-label={t('chat.retrievalDepth.label')}
        aria-description={selected.label}
        title={t(
          pinned ? 'chat.retrievalDepth.pinned' : 'chat.retrievalDepth.hint',
        )}
        className={cn(
          COMPOSER_PILL,
          value === undefined ? COMPOSER_PILL_IDLE : COMPOSER_PILL_ON,
          'min-h-0 w-auto px-space-sm',
        )}
      >
        <Telescope aria-hidden />
        {value === undefined ? t('chat.retrievalDepth.label') : selected.label}
      </SelectTrigger>
      <SelectContent className="max-h-[min(25rem,var(--available-height))] w-80">
        <SelectGroup>
          <SelectLabel className="pt-space-2xs">
            {t(
              pinned
                ? 'chat.retrievalDepth.pinned'
                : 'chat.retrievalDepth.next',
            )}
          </SelectLabel>
          {choices.map(({ depth, label, description }) => (
            <SelectItem
              key={id(depth)}
              value={id(depth)}
              aria-label={label}
              aria-description={description}
              className="py-space-sm"
            >
              <span className="block">{label}</span>
              <span className="block text-xs leading-relaxed font-normal text-fg-muted">
                {description}
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
  if (!preference) return picker
  return (
    <div className="inline-flex shrink-0 items-center gap-space-2xs">
      {picker}
      <Tooltip content={pinLabel} asChild>
        <button
          type="button"
          aria-label={pinLabel}
          aria-pressed={pinned}
          disabled={disabled}
          className={cn(
            COMPOSER_PILL,
            pinned ? COMPOSER_PILL_ON : COMPOSER_PILL_IDLE,
          )}
          onClick={() => {
            // Keep the value shown for the current question when unpinning.
            if (pinned) onChange(value)
            save(pinned ? undefined : (value ?? null))
          }}
        >
          <Pin aria-hidden className={pinned ? 'fill-current' : undefined} />
        </button>
      </Tooltip>
    </div>
  )
}
