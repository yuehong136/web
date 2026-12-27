import {
  Children,
  Fragment,
  isValidElement,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Ellipsis, LoaderCircle } from 'lucide-react'
import { Button, type ButtonProps } from '@/components/ui/button'
import {
  ActionMenu,
  ActionMenuCheckboxItem,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { useIsPhone } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import {
  HeaderActionButton,
  HeaderActionRow,
  type HeaderAction,
  type HeaderActionsValue,
} from './header-action-row'
import type { PageBack } from './phone-title-row'
import './phone-head.css'

export type { HeaderAction, HeaderActionsValue }

const isAction = (item: unknown): item is HeaderAction =>
  typeof item === 'object' &&
  item !== null &&
  'label' in item &&
  !isValidElement(item)

/** The list behind `actions`, or null when it is free-form content. */
export function declaredActions(
  value: HeaderActionsValue,
): HeaderAction[] | null {
  if (!value) return []
  if (!Array.isArray(value)) return fromButtons(value as ReactNode)
  const items: unknown[] = value.filter(Boolean)
  return items.every(isAction) ? items : null
}

/** The declared way up, for the title row. */
export function backAction(value: HeaderActionsValue): PageBack | undefined {
  const action = declaredActions(value)?.find((item) => item.back)
  return (
    action && {
      label: action.label,
      to: action.to,
      onSelect: (event) => action.onSelect?.(event.currentTarget, event),
    }
  )
}

const flatten = (node: ReactNode): ReactNode[] =>
  Children.toArray(node).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? flatten(child.props.children)
      : [child],
  )

/** Pages that still pass bare buttons, primary last, fold the same way. */
function fromButtons(node: ReactNode): HeaderAction[] | null {
  const buttons = flatten(node)
  const actions = buttons.map((button, index): HeaderAction | null => {
    if (!isValidElement<ButtonProps>(button) || button.type !== Button)
      return null
    const { props } = button
    const parts = Children.toArray(props.children)
    const label = parts.filter((part) => typeof part === 'string').join('')
    if (props.asChild || !label) return null
    return {
      key: String(button.key ?? index),
      label,
      icon: props.leftIcon ?? parts.find(isValidElement),
      primary: index === buttons.length - 1,
      onSelect: (_opener, event) =>
        props.onClick?.(event as MouseEvent<HTMLButtonElement>),
      form: props.type === 'submit' ? props.form : undefined,
      disabled: props.disabled,
      pending: props.loading,
      danger: props.variant === 'destructive',
      variant: props.variant,
      size: props.size,
    }
  })
  return actions.every((action) => action !== null) && actions.length
    ? actions
    : null
}

function MenuItem({
  action,
  opener,
  phone,
}: {
  action: HeaderAction
  opener: () => HTMLElement | null
  phone: boolean
}) {
  const { label, pending, hint, to, form } = action
  const disabled = action.disabled || pending
  const content = (
    <>
      <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
        {pending ? (
          <LoaderCircle className="size-icon-sm animate-spin motion-reduce:animate-none" />
        ) : (
          (action.icon ?? action.phoneIcon)
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={cn(disabled && 'opacity-50')}>{label}</span>
        {hint ? <span className="text-xs text-fg-subtle">{hint}</span> : null}
      </span>
    </>
  )
  const className = cn(
    'phone-head-item max-w-72 [&_svg]:size-icon-sm',
    phone && 'min-h-11',
  )
  if (action.pressed !== undefined)
    return (
      <ActionMenuCheckboxItem
        closeOnClick
        className={className}
        checked={action.pressed}
        disabled={disabled}
        onClick={(event) => action.onSelect?.(opener(), event)}
      >
        {content}
      </ActionMenuCheckboxItem>
    )
  return (
    <ActionMenuItem
      className={className}
      danger={action.danger}
      disabled={disabled}
      aria-busy={pending || undefined}
      onPointerEnter={action.onIntent}
      onFocus={action.onIntent}
      render={to && !disabled ? <Link to={to} /> : undefined}
      onSelect={(event) => {
        if (form) {
          const target = document.getElementById(form)
          if (target instanceof HTMLFormElement) target.requestSubmit()
        } else action.onSelect?.(opener(), event)
      }}
    >
      {content}
    </ActionMenuItem>
  )
}

function MoreMenu({
  actions,
  phone = false,
}: {
  actions: HeaderAction[]
  phone?: boolean
}) {
  const { t } = useTranslation()
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <ActionMenu>
      <ActionMenuTrigger asChild>
        <Button
          ref={trigger}
          variant="ghost"
          size="icon"
          className={phone ? 'size-11' : undefined}
          aria-label={t('common.patterns.header.more')}
        >
          <Ellipsis className="size-icon-md" aria-hidden="true" />
        </Button>
      </ActionMenuTrigger>
      <ActionMenuContent align="end">
        {actions.map((action) =>
          action.menu ? (
            <Fragment key={action.key}>{action.menu}</Fragment>
          ) : (
            <MenuItem
              key={action.key}
              action={action}
              phone={phone}
              opener={() => trigger.current}
            />
          ),
        )}
      </ActionMenuContent>
    </ActionMenu>
  )
}

/**
 * Marks the group `data-tight` when the head's title is cut short, so button
 * labels can give their room to it.
 */
function useTightHead(enabled: boolean) {
  const group = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = group.current
    const head = element?.closest('header')
    if (!enabled || !element || !head) return
    const fit = () => {
      const title = head.querySelector('h1 [data-title-text]')
      element.toggleAttribute('data-tight', false)
      element.toggleAttribute(
        'data-tight',
        Boolean(title && title.scrollWidth > title.clientWidth),
      )
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(head)
    return () => observer.disconnect()
  })
  return group
}

function FoldedActions({ actions: all }: { actions: HeaderAction[] }) {
  const group = useTightHead(true)
  const actions = all.filter((action) => !action.back)
  const [first] = actions
  const primary =
    actions.find((action) => action.primary) ??
    (actions.length === 1 && !first.danger && !first.menu ? first : undefined)
  const rest = actions.filter((action) => action !== primary)
  if (!actions.length) return null
  return (
    <div
      ref={group}
      data-slot="header-actions"
      className="flex shrink-0 items-center gap-space-2xs"
    >
      {primary
        ? (primary.control ?? <HeaderActionButton action={primary} phone />)
        : null}
      {rest.length ? <MoreMenu phone actions={rest} /> : null}
    </div>
  )
}

/** Wide screens keep only the actions marked `more` in a menu. */
function gatherMore(value: HeaderActionsValue): HeaderActionsValue {
  if (!Array.isArray(value)) return value
  const declared = declaredActions(value)
  const more = declared?.filter((action) => action.more)
  if (!declared || !more?.length) return value
  const shown = declared.filter((action) => !action.more)
  return [
    ...shown.filter((action) => !action.primary),
    { key: 'more', label: '', control: <MoreMenu actions={more} /> },
    ...shown.filter((action) => action.primary),
  ]
}

/** The actions of a page head, folded on phones when they are declared. */
export function HeaderActions({
  actions,
  ...row
}: Parameters<typeof HeaderActionRow>[0]) {
  const phone = useIsPhone()
  const declared = phone ? declaredActions(actions) : null
  return declared ? (
    <FoldedActions actions={declared} />
  ) : (
    <HeaderActionRow actions={gatherMore(actions)} {...row} />
  )
}
