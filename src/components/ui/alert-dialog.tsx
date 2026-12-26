import * as React from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { Button, type ButtonProps } from './button'
import { useActivePortalTheme, usePortalContainer } from './portal-theme'
import { dialogOverlayClass } from './dialog'
import { dialogPanelMotionClass } from './overlay-motion'

export interface AlertDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
}

export interface AlertDialogContentProps extends React.HTMLAttributes<HTMLDivElement> {
  theme?: string | null
}
export interface AlertDialogHeaderProps extends React.HTMLAttributes<HTMLDivElement> {}
export interface AlertDialogFooterProps extends React.HTMLAttributes<HTMLDivElement> {}
export interface AlertDialogTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {}
export interface AlertDialogDescriptionProps extends React.HTMLAttributes<HTMLParagraphElement> {}
export interface AlertDialogActionProps extends ButtonProps {}
export interface AlertDialogCancelProps extends ButtonProps {}

const AlertDialogContext = React.createContext<
  | {
      open: boolean
      onOpenChange: (open: boolean) => void
    }
  | undefined
>(undefined)

/**
 * AlertDialog 组件
 *
 * 用于需要用户确认的重要操作
 * 不可通过点击遮罩层关闭
 *
 * @deprecated Use `ConfirmDialog` from `@/components/ui/confirm-dialog`. Kept
 * only for `pages/settings/channels/index.tsx`, whose changes go through the
 * channel programme; do not add new callers.
 */
export const AlertDialog: React.FC<AlertDialogProps> = ({
  open,
  onOpenChange,
  children,
}) => {
  return (
    <AlertDialogContext.Provider value={{ open, onOpenChange }}>
      {children}
    </AlertDialogContext.Provider>
  )
}

export const AlertDialogTrigger: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement>
> = ({ children, onClick, ...props }) => {
  const context = React.useContext(AlertDialogContext)
  if (!context) {
    throw new Error('AlertDialogTrigger must be used within AlertDialog')
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    context.onOpenChange(true)
    onClick?.(e)
  }

  return (
    <button onClick={handleClick} {...props}>
      {children}
    </button>
  )
}

/**
 * AlertDialog 内容容器
 */
export const AlertDialogContent: React.FC<
  AlertDialogContentProps & {
    children: React.ReactNode
  }
> = ({ className, children, theme, ...props }) => {
  const context = React.useContext(AlertDialogContext)
  if (!context) {
    throw new Error('AlertDialogContent must be used within AlertDialog')
  }

  const { open } = context
  const portalContainer = usePortalContainer()
  const scopedTheme = useActivePortalTheme(open, theme)

  // Handle escape key - AlertDialog 不响应 ESC 关闭
  React.useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden'
    }
    return () => {
      // An inline value left behind would outrank the lock of a Dialog.
      document.body.style.overflow = ''
    }
  }, [open])

  if (!open) return null

  const content = (
    <div
      data-theme={scopedTheme}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
    >
      {/* Overlay - 不可点击关闭 */}
      <div className={dialogOverlayClass} />

      {/* AlertDialog Container */}
      <div
        className={cn(
          'relative z-10 w-full max-w-md rounded-radius-xl border border-line shadow-elevation-high',
          'bg-overlay text-fg',
          dialogPanelMotionClass,
          'p-space-lg',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </div>
  )

  return createPortal(content, portalContainer ?? document.body)
}

/**
 * AlertDialog 头部
 */
export const AlertDialogHeader: React.FC<AlertDialogHeaderProps> = ({
  className,
  ...props
}) => <div className={cn('space-y-space-xs', className)} {...props} />

/**
 * AlertDialog 底部
 */
export const AlertDialogFooter: React.FC<AlertDialogFooterProps> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      'mt-space-lg flex items-center justify-end gap-space-sm',
      className,
    )}
    {...props}
  />
)

/**
 * AlertDialog 标题
 */
export const AlertDialogTitle: React.FC<AlertDialogTitleProps> = ({
  className,
  ...props
}) => (
  <h2
    className={cn('text-lg leading-7 font-semibold text-fg', className)}
    {...props}
  />
)

/**
 * AlertDialog 描述
 */
export const AlertDialogDescription: React.FC<AlertDialogDescriptionProps> = ({
  className,
  children,
  ...props
}) => (
  <div className={cn('text-sm text-fg-muted', className)} {...props}>
    {children}
  </div>
)

/**
 * AlertDialog 确认按钮
 */
export const AlertDialogAction: React.FC<AlertDialogActionProps> = ({
  onClick,
  ...props
}) => {
  const context = React.useContext(AlertDialogContext)

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(e)
    context?.onOpenChange(false)
  }

  return <Button onClick={handleClick} {...props} />
}

/**
 * AlertDialog 取消按钮
 */
export const AlertDialogCancel: React.FC<AlertDialogCancelProps> = ({
  onClick,
  ...props
}) => {
  const context = React.useContext(AlertDialogContext)

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(e)
    context?.onOpenChange(false)
  }

  return <Button variant="outline" onClick={handleClick} {...props} />
}
