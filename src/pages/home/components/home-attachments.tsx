import { Paperclip } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import type { HomeAttachments } from '../hooks/use-home-attachments'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
  COMPOSER_PILL_ON,
} from '@/components/patterns/chat/composer-pill'

const loadTray = () => import('./home-attachment-tray')
const warmTray = () => void loadTray().catch(() => undefined)
export const HomeAttachmentTray = lazyPanel(async () => ({
  default: (await loadTray()).HomeAttachmentTray,
}))

/** Paperclip pill: opens the tray and counts the files ready to send. */
export function HomeAttachmentPill({
  attachments,
  disabled,
}: {
  attachments: HomeAttachments
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const { open, readyCount } = attachments
  return (
    <button
      type="button"
      className={cn(
        COMPOSER_PILL,
        readyCount > 0 && 'px-space-sm',
        open ? COMPOSER_PILL_ON : COMPOSER_PILL_IDLE,
      )}
      onPointerEnter={warmTray}
      onFocus={warmTray}
      aria-pressed={open}
      disabled={disabled}
      onClick={() => attachments.setOpen(!open)}
      aria-label={t('home.input.addAttachment')}
      title={t('home.input.addAttachment')}
    >
      <Paperclip aria-hidden="true" />
      {readyCount > 0 && <span className="font-mono">{readyCount}</span>}
    </button>
  )
}

/** One line under the composer while files upload, fail or wait to be sent. */
export function HomeAttachmentHint({
  attachments,
}: {
  attachments: HomeAttachments
}) {
  const { t } = useTranslation()
  if (attachments.uploading)
    return (
      <span className="inline-flex items-center gap-space-xs">
        <Spinner size="sm" />
        {t('home.attachments.uploadingHint')}
      </span>
    )
  if (attachments.hasError) {
    const hint = t('home.attachments.errorHint')
    return attachments.open ? (
      <output className="text-danger-fg">{hint}</output>
    ) : (
      <button
        type="button"
        className="text-danger-fg underline underline-offset-2"
        onClick={() => attachments.setOpen(true)}
      >
        {hint}
      </button>
    )
  }
  if (attachments.readyCount > 0)
    return t('home.attachments.ready', { count: attachments.readyCount })
  return null
}
