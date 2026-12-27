import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import { MoreHorizontal } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { cn } from '@/lib/utils'
import { ConversationRenameField } from './conversation-rename-field'

export interface ConversationListItem {
  key: string
  label: string
  /** Items with the same group are listed under one heading, in order. */
  group?: string
  /** The conversation's own address: its row is a link instead of a button. */
  href?: string
}

export interface ConversationListAction {
  key: string
  label: string
  icon?: ReactNode
  danger?: boolean
  /** `trigger` is the menu's button: where focus belongs after a dialog. */
  onSelect: (item: ConversationListItem, trigger: HTMLElement | null) => void
}

/** Renaming in the row itself, offered first in each conversation's menu. */
export interface ConversationListRename {
  label: string
  icon?: ReactNode
  /** Accessible name of the field. */
  fieldLabel: (item: ConversationListItem) => string
  /** A changed name; `item` still carries the one before. */
  onSave: (item: ConversationListItem, name: string) => void
  /** Names that could not be saved, by key. Their rows are open for another try. */
  failed: Readonly<Record<string, string>>
  failedLabel: string
  /** The reader keeps the old name instead of the one that failed. */
  onDiscard: (key: string) => void
}

export interface ConversationListProps {
  items: ConversationListItem[]
  activeKey?: string
  /** Opens a conversation without an address. */
  onSelect?: (key: string) => void
  /** The "new conversation" button above the list. */
  creation?: { label: string; icon?: ReactNode; onClick: () => void }
  groupLabel?: (group: string) => ReactNode
  rename?: ConversationListRename
  /** Per-conversation menu (delete…). */
  actions?: ConversationListAction[]
  /** Accessible name of a conversation's menu button. */
  actionsLabel?: (item: ConversationListItem) => string
  /** After the last conversation, where a longer list goes on. */
  footer?: ReactNode
  className?: string
}

/**
 * A side panel's conversations: a new-conversation button, then the
 * conversations grouped by date. The current one is marked with
 * `aria-current`; each has a menu that shows on hover or keyboard focus
 * (always on touch screens).
 */
export function ConversationList({
  items,
  activeKey,
  onSelect,
  creation,
  groupLabel,
  rename,
  actions = [],
  actionsLabel,
  footer,
  className,
}: ConversationListProps) {
  const groups = new Map<string, ConversationListItem[]>()
  for (const item of items) {
    const group = item.group ?? ''
    groups.set(group, [...(groups.get(group) ?? []), item])
  }
  return (
    <div className={cn('flex flex-col gap-space-2xs p-space-sm', className)}>
      {creation ? (
        <button
          type="button"
          onClick={creation.onClick}
          className="mb-space-xs flex items-center gap-space-sm rounded-radius-lg bg-fill-selected px-space-base py-space-sm text-sm font-medium text-fg outline-hidden transition-colors hover:bg-action-bg hover:text-action-fg focus-visible:ring-2 focus-visible:ring-line-focus motion-reduce:transition-none [&_svg]:size-icon-sm"
        >
          {creation.icon}
          {creation.label}
        </button>
      ) : null}
      {[...groups].map(([group, entries]) => (
        <section key={group || 'all'} className="min-w-0">
          {group && groupLabel ? (
            <h3 className="px-space-sm pt-space-sm pb-space-2xs text-xs font-medium text-fg-subtle">
              {groupLabel(group)}
            </h3>
          ) : null}
          <ul className="flex flex-col gap-space-2xs">
            {entries.map((item) => (
              <ConversationRow
                key={item.key}
                item={item}
                active={item.key === activeKey}
                onSelect={onSelect}
                rename={rename}
                actions={actions}
                actionsLabel={actionsLabel}
              />
            ))}
          </ul>
        </section>
      ))}
      {footer}
    </div>
  )
}

function ConversationRow({
  item,
  active,
  onSelect,
  rename,
  actions = [],
  actionsLabel,
}: Pick<
  ConversationListProps,
  'onSelect' | 'rename' | 'actions' | 'actionsLabel'
> & {
  item: ConversationListItem
  active: boolean
}) {
  const [wantsRename, setWantsRename] = useState(false)
  const failedName = rename?.failed[item.key]
  const renaming =
    rename !== undefined && (wantsRename || failedName !== undefined)
  const row = useRef<HTMLElement>(null)
  const menu = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  useLayoutEffect(() => {
    if (renaming || !returnFocus.current) return
    returnFocus.current = false
    row.current?.focus()
  }, [renaming])
  const hasMenu = rename !== undefined || actions.length > 0
  const face = {
    'data-conversation': item.key,
    'aria-current': active ? ('true' as const) : undefined,
    className: cn(
      'flex w-full min-w-0 items-center rounded-radius-md px-space-sm py-space-xs text-start text-sm outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-line-focus motion-reduce:transition-none',
      hasMenu && 'pe-space-2xl',
      active ? 'bg-fill-selected text-fg' : 'text-fg hover:bg-fill-hover',
    ),
    children: <span className="truncate">{item.label}</span>,
  }
  return (
    <li className="group/conversation relative">
      {rename && renaming ? (
        <ConversationRenameField
          name={failedName ?? item.label}
          label={rename.fieldLabel(item)}
          error={failedName === undefined ? undefined : rename.failedLabel}
          onFinish={(name, byKey) => {
            returnFocus.current = byKey
            setWantsRename(false)
            if (name && name !== item.label) rename.onSave(item, name)
            else if (failedName !== undefined) rename.onDiscard(item.key)
          }}
        />
      ) : item.href ? (
        <Link ref={row as Ref<HTMLAnchorElement>} to={item.href} {...face} />
      ) : (
        <button
          ref={row as Ref<HTMLButtonElement>}
          type="button"
          onClick={() => onSelect?.(item.key)}
          {...face}
        />
      )}
      {hasMenu ? (
        <ActionMenu>
          <ActionMenuTrigger asChild>
            <Button
              ref={menu}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={actionsLabel?.(item) ?? item.label}
              className={cn(
                'absolute top-1/2 right-space-2xs -translate-y-1/2 opacity-0 group-focus-within/conversation:opacity-100 group-hover/conversation:opacity-100 data-popup-open:opacity-100 [@media(hover:none)]:opacity-100',
                // Still there for the menu that is closing beside it.
                renaming && 'invisible',
              )}
            >
              <MoreHorizontal aria-hidden="true" className="size-icon-sm" />
            </Button>
          </ActionMenuTrigger>
          <ActionMenuContent
            align="end"
            // "Rename" hands the focus to the field. Not a function: that would
            // also take it from a dialog the menu has opened.
            finalFocus={!renaming}
          >
            {rename ? (
              <ActionMenuItem onSelect={() => setWantsRename(true)}>
                {rename.icon}
                {rename.label}
              </ActionMenuItem>
            ) : null}
            {actions.map((action) => (
              <ActionMenuItem
                key={action.key}
                danger={action.danger}
                onSelect={() => action.onSelect(item, menu.current)}
              >
                {action.icon}
                {action.label}
              </ActionMenuItem>
            ))}
          </ActionMenuContent>
        </ActionMenu>
      ) : null}
    </li>
  )
}
