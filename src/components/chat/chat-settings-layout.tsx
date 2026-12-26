import React, { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

/**
 * 设置项标签组件
 */
export const SettingLabel: React.FC<{
  children: React.ReactNode
  tooltip?: string
  htmlFor?: string
}> = ({ children, tooltip, htmlFor }) => (
  <Label
    htmlFor={htmlFor}
    className="cursor-pointer text-sm font-medium text-fg"
    title={tooltip}
  >
    {children}
  </Label>
)

/**
 * 设置项行组件
 */
export const SettingRow: React.FC<{
  label: string
  tooltip?: string
  children: React.ReactNode
  vertical?: boolean
}> = ({ label, tooltip, children, vertical = false }) => (
  <div className={vertical ? 'space-y-2' : 'flex items-center justify-between'}>
    <SettingLabel tooltip={tooltip}>{label}</SettingLabel>
    {children}
  </div>
)

/**
 * 聊天设置面板头部
 */
const ChatSettingsHeader: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useTranslation()

  return (
    <div className="flex items-center justify-between border-b border-line-subtle p-4">
      <h2 className="text-base font-medium text-fg">
        {t('chat.settings.title')}
      </h2>
      <Button
        variant="ghost"
        size="sm"
        onClick={onClose}
        className="h-8 w-8 p-0"
        aria-label={t('common.close')}
      >
        <X className="h-4 w-4 text-fg-subtle" />
      </Button>
    </div>
  )
}

/** An open list or menu of its own goes first; the next Escape is for the panel. */
const OPEN_POPUP = '[aria-haspopup][aria-expanded="true"]'

/**
 * The docked panel. On a phone it covers the page, so it takes the focus from
 * the button beneath it; whoever closes it gives the focus back.
 */
export function ChatSettingsFrame({
  onClose,
  children,
}: {
  onClose: () => void
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  const panel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (window.matchMedia?.('(width < 40rem)').matches)
      panel.current?.focus({ preventScroll: true })
  }, [])
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from any control inside it closes the panel.
    <section
      ref={panel}
      tabIndex={-1}
      aria-label={t('chat.settings.title')}
      onKeyDown={(event) => {
        if (
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          event.nativeEvent.isComposing ||
          !event.currentTarget.contains(event.target as Node) ||
          event.currentTarget.querySelector(OPEN_POPUP)
        )
          return
        event.preventDefault()
        onClose()
      }}
      className="flex h-full w-[min(420px,100vw)] flex-col border-l border-line bg-surface outline-hidden max-sm:absolute max-sm:inset-y-0 max-sm:right-0 max-sm:z-20"
    >
      <ChatSettingsHeader onClose={onClose} />
      {children}
    </section>
  )
}
