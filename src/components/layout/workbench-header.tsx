import * as React from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

/** `title` replaces the section label; `actions` sits at the header's end. */
export type WorkbenchHeaderPart = 'title' | 'actions'

interface WorkbenchHeaderContextValue {
  targets: Record<WorkbenchHeaderPart, HTMLElement | null>
  claim: (part: WorkbenchHeaderPart) => () => void
}

const WorkbenchHeaderContext =
  React.createContext<WorkbenchHeaderContextValue | null>(null)

/** Page templates that may hand their title row to the shell header. */
const TEMPLATE_ROOTS =
  '[data-slot="collection-template"],[data-slot="detail-template"],[data-slot="settings-template"]'

/**
 * Shell side: the header's portal targets and how many page templates claim
 * each part. AppShell renders the header from this state.
 */
export function useWorkbenchHeaderState() {
  const [title, setTitle] = React.useState<HTMLElement | null>(null)
  const [actions, setActions] = React.useState<HTMLElement | null>(null)
  const [claims, setClaims] = React.useState({ title: 0, actions: 0 })
  const claim = React.useCallback((part: WorkbenchHeaderPart) => {
    setClaims((current) => ({ ...current, [part]: current[part] + 1 }))
    return () =>
      setClaims((current) => ({ ...current, [part]: current[part] - 1 }))
  }, [])
  const titleClaimed = claims.title > 0
  const actionsClaimed = claims.actions > 0
  // Until it is claimed a target is hidden, and what is put there could not
  // measure itself: a bar that folds would show its wide form for a moment.
  const value = React.useMemo(
    () => ({
      targets: {
        title: titleClaimed ? title : null,
        actions: actionsClaimed ? actions : null,
      },
      claim,
    }),
    [title, actions, titleClaimed, actionsClaimed, claim],
  )
  return {
    value,
    titleClaimed,
    actionsClaimed,
    titleRef: setTitle,
    actionsRef: setActions,
  }
}

export const WorkbenchHeaderProvider = ({
  value,
  children,
}: React.PropsWithChildren<{ value: WorkbenchHeaderContextValue }>) => (
  <WorkbenchHeaderContext.Provider value={value}>
    {children}
  </WorkbenchHeaderContext.Provider>
)

export type WorkbenchHeaderPlacement = 'pending' | 'workbench' | 'inline'

/**
 * Template side: pass `bindRoot` as the template root's ref. Only the outermost
 * template inside the shell's task area owns the header; nested templates,
 * dialogs and standalone or embedded pages render their title inline. Until
 * the root mounts (`pending`) neither placement renders, so nothing flashes.
 */
export function useWorkbenchHeader(
  part: WorkbenchHeaderPart,
  /** False when the template draws no title, so the shell keeps its own. */
  enabled = true,
) {
  const context = React.useContext(WorkbenchHeaderContext)
  const [root, setRoot] = React.useState<HTMLElement | null>(null)
  const owns =
    !context || !enabled
      ? false
      : root
        ? Boolean(
            root.closest('[data-main-task-area]') &&
            !root.parentElement?.closest(TEMPLATE_ROOTS),
          )
        : null
  const claim = context?.claim
  React.useLayoutEffect(
    () => (owns && claim ? claim(part) : undefined),
    [owns, claim, part],
  )
  const placement: WorkbenchHeaderPlacement =
    owns === null ? 'pending' : owns ? 'workbench' : 'inline'
  return {
    bindRoot: setRoot,
    placement,
    target: owns ? (context?.targets[part] ?? null) : null,
  }
}

/** Puts `workbench` into the shell header, or `inline` where there is none. */
export function WorkbenchHeaderSlot({
  placement,
  target,
  inline,
  children,
}: {
  placement: WorkbenchHeaderPlacement
  target: HTMLElement | null
  inline: React.ReactNode
  children: React.ReactNode
}) {
  if (placement === 'inline') return <>{inline}</>
  return target ? createPortal(children, target) : null
}

/**
 * The bar of a page that draws its own, e.g. an editor or a conversation. In
 * the shell it takes the place of the shell's bar; elsewhere it is a header
 * row of its own. `ref` is the bar itself, set once it is in place.
 */
export function WorkbenchBar({
  className,
  children,
  ...props
}: React.ComponentPropsWithRef<'div'>) {
  const { bindRoot, placement, target } = useWorkbenchHeader('title')
  const bar = (
    <div
      className={cn('flex min-w-0 flex-1 items-center', className)}
      {...props}
    >
      {children}
    </div>
  )
  return placement === 'inline' ? (
    <header
      ref={bindRoot}
      className="flex min-h-13 shrink-0 items-center border-b border-line bg-surface px-space-sm py-space-xs"
    >
      {bar}
    </header>
  ) : (
    // The line under the bar; the desktop window's toolbar draws its own.
    <div
      ref={bindRoot}
      data-slot="workbench-bar"
      className="shrink-0 border-t border-line-subtle in-data-desktop-workbench:border-t-0"
    >
      <WorkbenchHeaderSlot placement={placement} target={target} inline={null}>
        {bar}
      </WorkbenchHeaderSlot>
    </div>
  )
}
