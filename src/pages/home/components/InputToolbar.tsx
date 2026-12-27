import { useId, useRef, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Paperclip, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
  COMPOSER_PILL_ON,
} from '@/components/patterns/chat/composer-pill'

interface InputToolbarProps {
  isSkillPanelOpen: boolean
  hasSelectedItems: boolean
  disabled?: boolean
  onAtClick: (open: boolean) => void
  onAttachmentClick?: () => void
  onInspirationClick?: () => void
  atButtonRef?: RefObject<HTMLButtonElement | null>
  panel?: ReactNode
  panelSide?: 'top' | 'bottom'
  panelFinalFocus?: () => boolean | HTMLElement
  size?: 'normal' | 'compact'
}

/** The trigger and anchored shell stay mounted while the picker code loads. */
export function InputToolbar({
  isSkillPanelOpen,
  hasSelectedItems,
  disabled = false,
  onAtClick,
  onAttachmentClick,
  onInspirationClick,
  atButtonRef,
  panel,
  panelSide = 'bottom',
  panelFinalFocus,
  size = 'normal',
}: InputToolbarProps) {
  const { t } = useTranslation()
  const id = useId()
  const popup = useRef<HTMLDivElement>(null)
  const dismissedOutside = useRef(false)
  const title = t('home.input.selectSkills', '选择连接器或应用')

  // Its buttons are items of the composer's own toolbar row.
  return (
    <>
      <Popover
        triggerId={id}
        open={isSkillPanelOpen && !disabled}
        onOpenChange={(next, event) => {
          dismissedOutside.current =
            !next &&
            (event.reason === 'outside-press' || event.reason === 'focus-out')
          onAtClick(next)
        }}
      >
        <PopoverTrigger id={id} asChild>
          <button
            type="button"
            ref={atButtonRef}
            disabled={disabled}
            aria-label={title}
            aria-keyshortcuts="@"
            title={title}
            className={cn(
              COMPOSER_PILL,
              isSkillPanelOpen || hasSelectedItems
                ? COMPOSER_PILL_ON
                : COMPOSER_PILL_IDLE,
            )}
          >
            <Plus aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent
          ref={popup}
          aria-label={title}
          align="start"
          side={panelSide}
          sideOffset={8}
          initialFocus={() => {
            dismissedOutside.current = false
            return window.matchMedia?.('(pointer: coarse)').matches
              ? popup.current
              : (popup.current?.querySelector('input') ?? popup.current)
          }}
          finalFocus={() =>
            dismissedOutside.current ? false : (panelFinalFocus?.() ?? true)
          }
          data-home-picker=""
          className="flex h-[clamp(13rem,36dvh,22rem)] w-[23rem] flex-col overscroll-contain p-space-sm"
        >
          {panel}
        </PopoverContent>
      </Popover>
      {onAttachmentClick && (
        <button
          type="button"
          onClick={onAttachmentClick}
          disabled={disabled}
          className={cn(COMPOSER_PILL, COMPOSER_PILL_IDLE)}
          aria-label={t('home.input.addAttachment', '添加附件')}
        >
          <Paperclip aria-hidden />
        </button>
      )}
      {size === 'normal' && onInspirationClick && (
        <button
          type="button"
          onClick={onInspirationClick}
          disabled={disabled}
          className={cn(COMPOSER_PILL, COMPOSER_PILL_IDLE)}
          aria-label={t('home.input.inspiration', '获取灵感')}
        >
          <Lightbulb aria-hidden />
        </button>
      )}
    </>
  )
}
