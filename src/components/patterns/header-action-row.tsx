import { Fragment, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, type ButtonProps } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** One thing a page head can do. The head decides how to show it. */
export interface HeaderAction {
  key: string
  /** Button text, menu text and accessible name. */
  label: string
  icon?: ReactNode
  /** Stays in view on phones; everything else moves into one menu there. */
  primary?: boolean
  /** Seldom needed: behind "More actions" on wide screens, too. */
  more?: boolean
  /** Leads up from the page; phones show it as the arrow before the title. */
  back?: boolean
  /** `opener` is what focus should return to, or a panel should hang from. */
  onSelect?: (opener: HTMLElement | null, event: MouseEvent) => void
  /** First sign of use, e.g. to load the panel it opens. */
  onIntent?: () => void
  /** Navigates instead of calling `onSelect`. */
  to?: string
  /** Submits this form instead of calling `onSelect`. */
  form?: string
  disabled?: boolean
  /** Second line in a menu: why it is disabled, or what it is doing. */
  hint?: string
  pending?: boolean
  /** On/off state of a toggle. */
  pressed?: boolean
  danger?: boolean
  /** Icon for phones, where wide screens show the label alone. */
  phoneIcon?: ReactNode
  /** Look on wide screens. */
  variant?: ButtonProps['variant']
  size?: ButtonProps['size']
  iconOnly?: boolean
  className?: string
  /** Wide-screen control used in place of a plain button. */
  control?: ReactNode
  /** Menu content on phones for a `control` that offers several choices. */
  menu?: ReactNode
}

/**
 * A declared list folds on phones: the primary action stays, the rest goes
 * into one menu. Other nodes are shown as they are.
 */
export type HeaderActionsValue =
  ReactNode | readonly (HeaderAction | false | null | undefined)[]

export function HeaderActionButton({
  action,
  phone = false,
}: {
  action: HeaderAction
  phone?: boolean
}) {
  const { label, iconOnly } = action
  const icon = action.icon ?? (phone ? action.phoneIcon : undefined)
  const text =
    phone && icon ? (
      // Gives way to the page title when the bar runs out of room.
      <span className="phone-head-label">{label}</span>
    ) : iconOnly ? null : (
      label
    )
  const props: ButtonProps = {
    variant: action.variant ?? (action.danger ? 'destructive' : undefined),
    size: phone && !icon ? undefined : action.size,
    leftIcon: icon,
    loading: action.pending,
    disabled: action.disabled,
    'aria-label': iconOnly && !phone ? label : undefined,
    title: iconOnly && !phone ? label : undefined,
    'aria-pressed': action.pressed,
    onPointerEnter: action.onIntent,
    onFocus: action.onIntent,
    className: cn(phone && 'phone-head-action', action.className),
  }
  if (action.to && !action.disabled)
    return (
      <Button {...props} asChild>
        <Link to={action.to}>{text}</Link>
      </Button>
    )
  return (
    <Button
      {...props}
      type={action.form ? 'submit' : 'button'}
      form={action.form}
      onClick={
        action.onSelect &&
        ((event) => action.onSelect?.(event.currentTarget, event))
      }
    >
      {text}
    </Button>
  )
}

/** The actions side by side, as wide screens show them. */
export function HeaderActionRow({
  actions,
  status,
  className,
}: {
  actions: HeaderActionsValue
  /** Shown before the actions. */
  status?: ReactNode
  className?: string
}) {
  const row = Array.isArray(actions)
    ? (actions as readonly (HeaderAction | false | null | undefined)[])
        .filter((action) => !!action)
        .map((action) => (
          <Fragment key={action.key}>
            {action.control ?? <HeaderActionButton action={action} />}
          </Fragment>
        ))
    : (actions as ReactNode)
  const empty = !row || (Array.isArray(row) && !row.length)
  if (empty && status === undefined) return null
  return (
    <div className={className}>
      {status !== undefined ? (
        // Takes no room in the row until there is something to say.
        <output aria-live="polite" className="flex empty:absolute">
          {status}
        </output>
      ) : null}
      {row}
    </div>
  )
}
