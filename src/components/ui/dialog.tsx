import * as React from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Slot } from '@/components/ui/slot'
import { cn } from '@/lib/utils'
import {
  NativeDialogPortalContext,
  useActivePortalTheme,
  usePortalContainer,
} from './portal-theme'
import {
  dialogPanelMotionClass,
  scrimMotionClass,
  sidePanelMotionClass,
} from './overlay-motion'
import { playExit } from './exit-picture'
import {
  dialogOpeners,
  enterDialog,
  focusFirst,
  wrapDialogFocus,
} from './dialog-focus'
import { raiseToasts } from './toast-layer'

export interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
}

export interface DialogContentProps {
  className?: string
  children: React.ReactNode
  /** 覆盖 Portal 根节点主题，供 ScopedTheme 子树内弹窗使用 */
  theme?: string | null
  /** 弹窗尺寸 */
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | 'full'
  /**
   * `side` docks the dialog to the trailing edge as a full-height panel, for
   * forms that are filled in while the page behind stays in view. `size`
   * still sets its width.
   */
  placement?: 'center' | 'side'
  /** 是否显示关闭按钮 */
  showCloseButton?: boolean
  /** 点击遮罩层关闭 */
  closeOnOverlayClick?: boolean
  /** 用浏览器原生模态（showModal）打开；默认由组件自己把焦点留在面板内。 */
  modal?: boolean
  /** 触发元素会随操作消失时，指定关闭后的焦点目标。 */
  returnFocusRef?: React.RefObject<HTMLElement | null>
}

export interface DialogHeaderProps extends React.HTMLAttributes<HTMLDivElement> {}
export interface DialogTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {}
export interface DialogDescriptionProps extends React.HTMLAttributes<HTMLParagraphElement> {}
export interface DialogFooterProps extends React.HTMLAttributes<HTMLDivElement> {}
export interface DialogTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean
}

/** A flat scrim keeps the surrounding context visible. */
export const dialogOverlayClass = `fixed inset-0 bg-scrim ${scrimMotionClass}`

/** The 32px ghost close button shared by Dialog, Sheet and ConfirmDialog. */
export const dialogCloseClass =
  'absolute top-space-md right-space-md z-10 inline-flex size-[var(--control-height)] items-center justify-center rounded-radius-md text-fg-muted transition-colors duration-(--motion-fast) outline-hidden hover:bg-fill-hover hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus motion-reduce:transition-none'

const sizeClasses = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-6xl',
  '3xl': 'max-w-7xl',
  full: 'max-w-[calc(100vw-2rem)]',
}

const DialogContext = React.createContext<
  | {
      open: boolean
      onOpenChange: (open: boolean) => void
    }
  | undefined
>(undefined)

type DialogLabels = {
  title: HTMLHeadingElement | null
  description: HTMLParagraphElement | null
}
const DialogAccessibilityContext = React.createContext<
  | {
      titleId: string
      descriptionId: string
      registerTitle: (node: HTMLHeadingElement | null) => void
      registerDescription: (node: HTMLParagraphElement | null) => void
    }
  | undefined
>(undefined)
const syncDialogLabels = (
  dialog: HTMLDialogElement | null,
  labels: DialogLabels,
) => {
  if (!dialog) return
  for (const [kind, attribute] of [
    ['title', 'aria-labelledby'],
    ['description', 'aria-describedby'],
  ] as const) {
    const id = labels[kind]?.id
    if (id) dialog.setAttribute(attribute, id)
    else dialog.removeAttribute(attribute)
  }
}

/** Open dialogs, outermost first; only the last one answers Escape. */
const openDialogStack: symbol[] = []

export const Dialog: React.FC<DialogProps> = ({
  open,
  onOpenChange,
  children,
}) => {
  return (
    <DialogContext.Provider value={{ open, onOpenChange }}>
      {children}
    </DialogContext.Provider>
  )
}

export const DialogTrigger: React.FC<DialogTriggerProps> = ({
  children,
  onClick,
  asChild = false,
  ...props
}) => {
  const context = React.useContext(DialogContext)
  if (!context) {
    throw new Error('DialogTrigger must be used within Dialog')
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(e)
    if (!e.defaultPrevented) context.onOpenChange(true)
  }

  const Comp = asChild ? Slot : 'button'

  return (
    <Comp
      {...(asChild ? {} : { type: 'button' as const })}
      {...props}
      onClick={handleClick}
    >
      {children}
    </Comp>
  )
}

export const DialogClose: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement>
> = ({ children, onClick, ...props }) => {
  const context = React.useContext(DialogContext)
  if (!context) {
    throw new Error('DialogClose must be used within Dialog')
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(e)
    if (!e.defaultPrevented) context.onOpenChange(false)
  }

  return (
    <button type="button" onClick={handleClick} {...props}>
      {children}
    </button>
  )
}

export const DialogContent: React.FC<DialogContentProps> = (props) => {
  const context = React.useContext(DialogContext)
  if (!context) {
    throw new Error('DialogContent must be used within Dialog')
  }
  return context.open ? (
    <DialogSurface {...props} onOpenChange={context.onOpenChange} />
  ) : null
}

/**
 * Tab lands here when it leaves the panel, and is sent back in. Popups inside
 * the dialog keep their own order because nothing intercepts the key itself.
 */
const FocusEdge = ({
  panel,
  to,
  ref,
}: {
  panel: React.RefObject<HTMLElement | null>
  to: 'start' | 'end'
  ref?: React.Ref<HTMLSpanElement>
}) => (
  // eslint-disable-next-line jsx-a11y/no-aria-hidden-on-focusable -- focus never rests here
  <span
    ref={ref}
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- same
    tabIndex={0}
    aria-hidden="true"
    className="sr-only"
    onFocus={() => {
      if (panel.current) wrapDialogFocus(panel.current, to === 'start')
    }}
  />
)

/** Mounted while open. Descendant popups portal into the same dialog. */
const DialogSurface: React.FC<
  DialogContentProps & { onOpenChange: (open: boolean) => void }
> = ({
  className,
  children,
  theme,
  size = 'lg',
  placement = 'center',
  showCloseButton = true,
  closeOnOverlayClick = true,
  modal = false,
  returnFocusRef,
  onOpenChange,
}) => {
  const { t } = useTranslation()
  const portalContainer = usePortalContainer()
  const scopedTheme = useActivePortalTheme(true, theme)
  const dialogRef = React.useRef<HTMLDialogElement>(null)
  const [portalHost, setPortalHost] = React.useState<HTMLDialogElement | null>(
    null,
  )
  const attachDialog = React.useCallback((node: HTMLDialogElement | null) => {
    dialogRef.current = node
    setPortalHost(node)
  }, [])
  const contentRef = React.useRef<HTMLDivElement>(null)
  const labels = React.useRef<DialogLabels>({ title: null, description: null })
  const id = React.useId()
  const registerLabel = React.useCallback(
    (
      kind: keyof DialogLabels,
      node: HTMLHeadingElement | HTMLParagraphElement | null,
    ) => {
      labels.current[kind] = node
      syncDialogLabels(dialogRef.current, labels.current)
    },
    [],
  )
  const accessibility = React.useMemo(
    () => ({
      titleId: `${id}-title`,
      descriptionId: `${id}-description`,
      registerTitle: (node: HTMLHeadingElement | null) =>
        registerLabel('title', node),
      registerDescription: (node: HTMLParagraphElement | null) =>
        registerLabel('description', node),
    }),
    [id, registerLabel],
  )

  // Child refs register before this layout effect, so the native modal is named
  // before it opens, including when a caller supplies a custom title id.
  React.useLayoutEffect(() => {
    syncDialogLabels(dialogRef.current, labels.current)
  })

  // Read before any child mounts: an autofocused field would hide the opener.
  const [openers] = React.useState(dialogOpeners)
  const endRef = React.useRef<HTMLSpanElement>(null)

  // React replaces the native dialog when a ScopedTheme portal mounts.
  React.useLayoutEffect(() => {
    const dialog = dialogRef.current
    const panel = contentRef.current
    if (!dialog || !panel) return
    const requested = panel.contains(document.activeElement)
      ? document.activeElement
      : null
    if (modal) dialog.showModal()
    enterDialog(panel, requested)
    const releaseToasts = raiseToasts(dialog, endRef.current)
    return () => {
      releaseToasts()
      if (modal) dialog.close()
    }
  }, [modal, portalContainer])

  const leave = React.useEffectEvent(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    playExit(dialog)
    const target = returnFocusRef?.current
    requestAnimationFrame(() => {
      const active = document.activeElement
      // Another dialog or the caller may have taken focus in the meantime.
      const unclaimed =
        !active ||
        active === document.body ||
        active === openers[0] ||
        dialog.contains(active)
      if (unclaimed) focusFirst(target ? [target, ...openers] : openers)
    })
  })
  // Cleanup runs while the dialog is still in the document.
  React.useLayoutEffect(() => () => leave(), [])

  const closeFromEscape = React.useEffectEvent(() => onOpenChange(false))
  // Handle escape key: only the topmost open dialog closes. Every open dialog
  // listens on document and the outer one registered first, so without the
  // stack Escape in a nested dialog would close its parent instead.
  React.useEffect(() => {
    const token = Symbol('dialog')
    openDialogStack.push(token)
    const handleEscape = (event: KeyboardEvent) => {
      if (openDialogStack.at(-1) !== token) return
      // Nested layers handle their own Escape, and IME can dismiss candidates.
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !event.isComposing
      ) {
        // Base UI confirmations live inside the native modal. Leave Escape
        // to that layer even while initial focus is moving to its controls.
        if (dialogRef.current?.querySelector('[role="alertdialog"]')) return
        // Avoid a second native cancel after closing this controlled modal.
        if (modal) event.preventDefault()
        closeFromEscape()
      }
    }
    document.addEventListener('keydown', handleEscape)
    // A class, because Base UI menus and confirmations save and restore the
    // inline style for their own lock, and would put ours back after closing.
    document.body.classList.add('overflow-hidden')

    return () => {
      document.removeEventListener('keydown', handleEscape)
      openDialogStack.splice(openDialogStack.indexOf(token), 1)
      // The page scrolls again only once the last dialog has closed.
      if (!openDialogStack.length)
        document.body.classList.remove('overflow-hidden')
    }
  }, [modal])

  const content = (
    <dialog
      ref={attachDialog}
      open={modal ? undefined : true}
      onCancel={(event) => {
        event.preventDefault()
        if (!event.currentTarget.querySelector('[role="alertdialog"]'))
          onOpenChange(false)
      }}
      data-theme={scopedTheme}
      data-placement={placement}
      className={cn(
        'fixed inset-0 z-50 m-0 flex h-screen max-h-none w-screen max-w-none border-0 bg-transparent',
        placement === 'side'
          ? 'justify-end p-0'
          : 'items-center justify-center p-4',
      )}
      aria-modal="true"
    >
      {!modal && <FocusEdge panel={contentRef} to="end" />}
      {/* Overlay */}
      {closeOnOverlayClick ? (
        <button
          type="button"
          tabIndex={-1}
          data-slot="dialog-scrim"
          aria-label={t('common.closeDialog')}
          className={dialogOverlayClass}
          onClick={() => onOpenChange(false)}
        />
      ) : (
        <div data-slot="dialog-scrim" className={dialogOverlayClass} />
      )}

      {/* Dialog Container */}
      <div
        ref={contentRef}
        tabIndex={-1}
        data-slot="dialog-panel"
        className={cn(
          'relative z-10 flex w-full flex-col border-line shadow-elevation-high outline-hidden',
          // Native <dialog> defaults to black text; inherit the theme instead.
          'bg-overlay text-fg',
          placement === 'side'
            ? ['h-full border-l', sidePanelMotionClass]
            : [
                'max-h-[calc(100vh-2rem)] rounded-radius-xl border',
                dialogPanelMotionClass,
              ],
          sizeClasses[size],
          className,
        )}
      >
        {/* Close Button */}
        {showCloseButton && (
          <button
            type="button"
            data-slot="dialog-close"
            onClick={() => onOpenChange(false)}
            className={dialogCloseClass}
          >
            <X className="size-icon-sm" aria-hidden="true" />
            <span className="sr-only">{t('common.close')}</span>
          </button>
        )}

        <DialogAccessibilityContext.Provider value={accessibility}>
          <NativeDialogPortalContext.Provider value={portalHost}>
            {children}
          </NativeDialogPortalContext.Provider>
        </DialogAccessibilityContext.Provider>
      </div>
      {!modal && <FocusEdge ref={endRef} panel={contentRef} to="start" />}
    </dialog>
  )

  return createPortal(content, portalContainer ?? document.body)
}

/**
 * Dialog 头部
 */
export const DialogHeader: React.FC<DialogHeaderProps> = ({
  className,
  ...props
}) => (
  <div
    className={cn('shrink-0 px-space-lg pt-space-lg pb-space-md', className)}
    {...props}
  />
)

/**
 * Dialog 标题
 */
export const DialogTitle: React.FC<DialogTitleProps> = ({
  className,
  children,
  id,
  ...props
}) => {
  const accessibility = React.useContext(DialogAccessibilityContext)
  return (
    <h2
      ref={(node) => accessibility?.registerTitle(node)}
      id={id ?? accessibility?.titleId}
      className={cn(
        'pr-space-2xl text-lg leading-7 font-semibold text-fg',
        className,
      )}
      {...props}
    >
      {children}
    </h2>
  )
}

/**
 * Dialog 描述文本
 */
export const DialogDescription: React.FC<DialogDescriptionProps> = ({
  className,
  id,
  ...props
}) => {
  const accessibility = React.useContext(DialogAccessibilityContext)
  return (
    <p
      ref={(node) => accessibility?.registerDescription(node)}
      id={id ?? accessibility?.descriptionId}
      className={cn('mt-space-xs text-sm text-fg-muted', className)}
      {...props}
    />
  )
}

/**
 * Dialog 主体：头部与底栏之间的滚动区域，长内容滚动时底栏保持可见。
 */
export const DialogBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      'min-h-0 flex-1 overflow-y-auto px-space-lg pb-space-lg',
      className,
    )}
    {...props}
  />
)

/**
 * Dialog 底部
 */
export const DialogFooter: React.FC<DialogFooterProps> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      'flex shrink-0 items-center justify-end gap-space-sm border-t border-line px-space-lg py-space-base',
      className,
    )}
    {...props}
  />
)
