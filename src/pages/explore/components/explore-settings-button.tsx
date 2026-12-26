import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'

interface ExploreSettingsButtonProps {
  ref: Ref<HTMLButtonElement>
  open: boolean
  onToggle: () => void
  unsaved: boolean
}

/** Folds the settings panel in and out, and tells that it holds edits. */
export function ExploreSettingsButton({
  ref,
  open,
  onToggle,
  unsaved,
}: ExploreSettingsButtonProps) {
  const { t } = useTranslation()
  const label = t(
    unsaved
      ? 'explore.header.chatSettingsUnsaved'
      : 'explore.header.chatSettings',
  )
  return (
    <Tooltip content={label} asChild>
      <Button
        ref={ref}
        type="button"
        variant="ghost"
        size="icon-sm"
        className="relative"
        aria-label={label}
        aria-pressed={open}
        onClick={onToggle}
      >
        <SlidersHorizontal aria-hidden="true" />
        {unsaved ? (
          <span
            data-unsaved
            aria-hidden="true"
            className="absolute top-space-2xs right-space-2xs size-1.5 animate-in rounded-radius-full bg-warning-fg ring-2 ring-surface duration-(--motion-menu) ease-(--ease-out) fade-in-0 zoom-in-50 motion-reduce:animate-none"
          />
        ) : null}
      </Button>
    </Tooltip>
  )
}
