import * as React from 'react'
import {
  ModalRoot,
  ModalTitle,
  ModalDescription,
  ModalClose,
  ModalContent,
} from '@/components/ui/modal-primitives'
import { X } from 'lucide-react'
import { QueryClientContext } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { Command } from '@/components/ui/command'
import { Button } from '@/components/ui/button'
import { KbdShortcut } from '@/components/ui/kbd'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { usePaletteAskItem } from './palette-ask-item'
import { usePaletteEntityItems } from './palette-entity-items'
import {
  groupInScope,
  highlightMatch,
  leadWithRecent,
  PALETTE_GROUPS,
  PALETTE_SCOPES,
  usePaletteCommandItems,
  type PaletteGroup,
  type PaletteItem,
  type PaletteScope,
} from './palette-items'
import { recentDestinations } from './recent-destinations'
import type { ProductCommand } from './types'

interface CommandPaletteProps {
  commands: ProductCommand[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onExecute: (command: ProductCommand) => void
}

/**
 * ⌘/Ctrl K palette: commands, workspace and settings pages plus conversations,
 * knowledge bases, apps, agents and connectors, grouped, with a scope switch
 * (Tab cycles it). Whatever is typed can also be asked in a new conversation.
 */
export const CommandPalette: React.FC<CommandPaletteProps> = ({
  commands,
  open,
  onOpenChange,
  onExecute,
}) => {
  const { t } = useTranslation()
  const inputRef = React.useRef<HTMLInputElement>(null)
  return (
    <ModalRoot open={open} onOpenChange={onOpenChange}>
      <ModalContent
        data-command-palette
        className="top-[min(16dvh,6rem)] flex max-h-[calc(100dvh-min(16dvh,6rem)-var(--space-lg))] w-[calc(100%-var(--space-xl))] max-w-2xl translate-y-0 flex-col overflow-hidden border-line-subtle"
        initialFocus={inputRef}
      >
        <ModalTitle className="sr-only">
          {t('desktop.commands.paletteLabel')}
        </ModalTitle>
        <ModalDescription className="sr-only">
          {t('desktop.commands.paletteDescription')}
        </ModalDescription>
        <PaletteBody
          inputRef={inputRef}
          commands={commands}
          onExecute={onExecute}
          onClose={() => onOpenChange(false)}
        />
      </ModalContent>
    </ModalRoot>
  )
}

interface PaletteBodyProps {
  inputRef: React.RefObject<HTMLInputElement | null>
  commands: ProductCommand[]
  onExecute: (command: ProductCommand) => void
  onClose: () => void
}

const NO_ENTITIES = { items: [] as PaletteItem[], loading: false }

/** Key names are printed on the caps as-is in every language. */
const KEY_CAPS = {
  select: ['↑', '↓'],
  open: ['Enter'],
  scope: ['Tab'],
  close: ['Esc'],
} as const

const PaletteBody = (props: PaletteBodyProps) => {
  const [query, setQuery] = React.useState('')
  const [scope, setScope] = React.useState<PaletteScope>('all')
  const queryClient = React.useContext(QueryClientContext)
  const state = { ...props, query, setQuery, scope, setScope }
  // Data results need a Query client; bare command hosts keep commands only.
  return queryClient ? (
    <PaletteWithEntities {...state} />
  ) : (
    <PaletteResults {...state} entities={NO_ENTITIES} />
  )
}

interface PaletteState extends PaletteBodyProps {
  query: string
  setQuery: (query: string) => void
  scope: PaletteScope
  setScope: (scope: PaletteScope) => void
}

const PaletteWithEntities = (props: PaletteState) => {
  const entities = usePaletteEntityItems(props.query, props.onClose)
  return <PaletteResults {...props} entities={entities} />
}

const groupLabels: Record<Exclude<PaletteGroup, 'ask'>, string> = {
  recent: 'desktop.commands.palette.groups.recent',
  conversations: 'desktop.commands.palette.groups.conversations',
  knowledge: 'desktop.commands.palette.groups.knowledge',
  apps: 'desktop.commands.palette.groups.apps',
  agents: 'desktop.commands.palette.groups.agents',
  connectors: 'desktop.commands.palette.groups.connectors',
  settings: 'desktop.commands.palette.groups.settings',
  navigation: 'desktop.commands.palette.groups.navigation',
  commands: 'desktop.commands.palette.groups.commands',
}

const PaletteResults = ({
  inputRef,
  commands,
  onExecute,
  onClose,
  query,
  setQuery,
  scope,
  setScope,
  entities,
}: PaletteState & { entities: { items: PaletteItem[]; loading: boolean } }) => {
  const { t } = useTranslation()
  const hintsId = React.useId()
  const commandItems = usePaletteCommandItems({
    commands,
    query,
    onExecute,
    onClose,
  })
  const askItem = usePaletteAskItem(query, onClose)
  const recents = recentDestinations.use()
  const { pathname } = useLocation()
  const found = [...entities.items, ...commandItems]
  const items = askItem
    ? [...found, askItem]
    : leadWithRecent(found, recents, pathname)
  const scopeLabel = (value: PaletteScope) =>
    t(`desktop.commands.palette.scopes.${value}`)
  const cycleScope = (step: number) => {
    const index = PALETTE_SCOPES.indexOf(scope)
    setScope(
      PALETTE_SCOPES[
        (index + step + PALETTE_SCOPES.length) % PALETTE_SCOPES.length
      ],
    )
  }
  const visible = items.filter((item) => groupInScope(item.group, scope))
  // Alone, the row that asks says why it is; results are set off by a line.
  const askHeading =
    visible.length > 1
      ? undefined
      : entities.loading
        ? t('desktop.commands.palette.searching')
        : t('desktop.commands.palette.nothingFound')
  const groups = PALETTE_GROUPS.map((group) => ({
    id: group,
    heading: group === 'ask' ? askHeading : t(groupLabels[group]),
    className:
      group === 'ask' && !askHeading
        ? 'mt-space-xs border-t border-line-subtle pt-space-xs'
        : undefined,
    items: visible.filter((item) => item.group === group),
  }))
  const select = (item: PaletteItem) => {
    // Pages are remembered when they are visited, from wherever that was.
    if (item.recent && !item.recent.startsWith('/'))
      recentDestinations.remember(item.recent)
    item.run()
  }

  return (
    <Command
      groups={groups}
      className="flex-1 bg-transparent"
      listClassName="max-h-96"
      input={{
        ref: inputRef,
        'aria-label': t('desktop.commands.paletteLabel'),
        'aria-describedby': hintsId,
        placeholder: t('desktop.commands.searchPlaceholder'),
        className: 'text-base',
        onKeyDown: (event) => {
          // In an empty field the list takes Space for a choice and would leave
          // the page; here it can only be the start of what is typed.
          if (event.key === ' ' && !query) event.preventDefault()
          if (
            event.key !== 'Tab' ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
          )
            return
          event.preventDefault()
          event.stopPropagation()
          cycleScope(event.shiftKey ? -1 : 1)
        },
      }}
      searchValue={query}
      onSearchChange={setQuery}
      actions={
        <ModalClose
          aria-label={t('common.close')}
          render={<Button type="button" variant="ghost" size="icon-sm" />}
        >
          <X aria-hidden className="size-icon-sm" />
        </ModalClose>
      }
      toolbar={
        <div className="shrink-0 overflow-x-auto px-space-sm pt-space-sm">
          <SegmentedControl
            size="sm"
            aria-label={t('desktop.commands.palette.scope')}
            value={scope}
            onValueChange={setScope}
            onClick={() => inputRef.current?.focus()}
            options={PALETTE_SCOPES.map((value) => ({
              value,
              label: scopeLabel(value),
            }))}
            className="min-w-max"
          />
          <p className="sr-only" aria-live="polite">
            {t('desktop.commands.palette.scopeAnnouncement', {
              scope: scopeLabel(scope),
            })}
          </p>
        </div>
      }
      empty={
        entities.loading
          ? t('desktop.commands.palette.searching')
          : t('desktop.commands.empty')
      }
      onSelect={select}
      footer={
        <footer
          id={hintsId}
          className="flex min-h-[var(--control-height)] shrink-0 flex-wrap items-center gap-x-space-md gap-y-space-2xs border-t border-line-subtle bg-sunken px-space-md py-space-2xs text-xs text-fg-subtle max-sm:hidden"
        >
          <span className="inline-flex items-center gap-space-xs">
            <KbdShortcut keys={KEY_CAPS.select} />
            {t('desktop.commands.palette.hints.select')}
          </span>
          <span className="inline-flex items-center gap-space-xs">
            <KbdShortcut keys={KEY_CAPS.open} />
            {t('desktop.commands.palette.hints.open')}
          </span>
          <span className="inline-flex items-center gap-space-xs">
            <KbdShortcut keys={KEY_CAPS.scope} />
            {t('desktop.commands.palette.hints.scope')}
          </span>
          <span className="inline-flex items-center gap-space-xs max-sm:hidden">
            <KbdShortcut keys={KEY_CAPS.close} />
            {t('desktop.commands.palette.hints.close')}
          </span>
          <output className="ml-auto">
            {entities.loading ? t('desktop.commands.palette.searching') : null}
          </output>
        </footer>
      }
    >
      {(item) => (
        <>
          {item.icon}
          <span className="min-w-0 truncate">
            {item.group === 'ask'
              ? item.title
              : highlightMatch(item.title, query)}
          </span>
          {item.subtitle ? (
            <span className="min-w-0 shrink-2 truncate text-xs text-fg-subtle">
              {item.subtitle}
            </span>
          ) : null}
          {item.meta || item.keys ? (
            <span className="ml-auto flex shrink-0 items-center gap-space-xs pl-space-sm text-xs text-fg-subtle">
              {item.meta}
              {item.keys ? <KbdShortcut keys={item.keys} /> : null}
            </span>
          ) : null}
        </>
      )}
    </Command>
  )
}
