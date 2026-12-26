import * as React from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Toaster } from 'sonner'
import { useResolvedAppearance } from '@/themes'
import { attachToastLayer, getToastLayer } from './toast-layer'
import './app-toaster.css'

const icons = {
  success: <CircleCheck className="size-icon-sm text-success-fg" />,
  info: <Info className="size-icon-sm text-info-fg" />,
  warning: <TriangleAlert className="size-icon-sm text-warning-fg" />,
  error: <CircleAlert className="size-icon-sm text-danger-fg" />,
  loading: (
    <LoaderCircle className="size-icon-sm animate-spin text-fg-muted motion-reduce:animate-none" />
  ),
  close: <X className="size-icon-xs" />,
}

/** Sonner reads its surface from these, so toasts follow scheme and mode. */
const surface = {
  '--width': '24rem',
  '--normal-bg': 'var(--color-overlay)',
  '--normal-border': 'var(--color-line)',
  '--normal-text': 'var(--color-fg)',
  '--border-radius': 'var(--radius-xl)',
} as React.CSSProperties

const offset = { top: 'var(--toast-top)' }

/**
 * Messages of the whole application, in one place for every entry point. They
 * drop into the middle of the page header, or right below it on narrow
 * screens: corners and the bottom edge belong to primary actions, the bulk
 * action bar and the chat composer.
 */
export function AppToaster() {
  const { t } = useTranslation()
  const { resolvedMode } = useResolvedAppearance()
  React.useLayoutEffect(attachToastLayer, [])

  return createPortal(
    <Toaster
      theme={resolvedMode === 'dark' ? 'dark' : 'light'}
      position="top-center"
      offset={offset}
      mobileOffset={offset}
      closeButton
      icons={icons}
      style={surface}
      className="app-toaster"
      containerAriaLabel={t('common.notifications')}
      toastOptions={{
        closeButtonAriaLabel: t('common.close'),
        className: 'app-toast',
      }}
    />,
    getToastLayer(),
  )
}
