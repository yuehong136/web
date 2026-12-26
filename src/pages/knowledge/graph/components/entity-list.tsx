import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { degreeOf, type GraphIndex } from '../graph-index'
import { typeName } from '../graph-text'
import type { TypeLook } from './graph-node-colors'
import { TypeGlyph } from './type-glyph'

type SortKey = 'name' | 'relations'

interface EntityListProps {
  index: GraphIndex
  looks: ReadonlyMap<string, TypeLook>
  hiddenTypes: ReadonlySet<string>
  selectedId: string | undefined
  onSelect: (id: string) => void
  onClose: () => void
}

/** The entities of the graph as text. It is one stop for Tab: the arrow keys
 * move through it and Enter selects, in the graph as well. */
export function EntityList({
  index,
  looks,
  hiddenTypes,
  selectedId,
  onSelect,
  onClose,
}: EntityListProps) {
  const { t, i18n } = useTranslation()
  const { language } = i18n
  const titleId = useId()
  const body = useRef<HTMLTableSectionElement>(null)
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({
    key: 'relations',
    descending: true,
  })
  const [stop, setStop] = useState<string>()
  const rows = useMemo(() => {
    const byName = new Intl.Collator(language, { numeric: true })
    const direction = sort.descending ? -1 : 1
    return [...index.nodes.values()]
      .filter((node) => !hiddenTypes.has(node.type))
      .map((node) => ({ node, relations: degreeOf(index, node.id) }))
      .sort(
        (a, b) =>
          (sort.key === 'relations'
            ? (a.relations - b.relations) * direction
            : 0) ||
          byName.compare(a.node.label, b.node.label) *
            (sort.key === 'name' ? direction : 1),
      )
  }, [index, hiddenTypes, sort, language])
  const isShown = (id: string | undefined) =>
    rows.some(({ node }) => node.id === id)
  const tabStop = isShown(stop)
    ? stop
    : isShown(selectedId)
      ? selectedId
      : rows[0]?.node.id

  // Selected in the graph, its row may be far down the list.
  useEffect(() => {
    if (selectedId !== undefined)
      body.current
        ?.querySelector('[data-selected]')
        ?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])

  const sortBy = (key: SortKey) =>
    setSort((current) => ({
      key,
      descending: current.key === key ? !current.descending : key !== 'name',
    }))

  const move = (event: KeyboardEvent<HTMLElement>) => {
    const buttons = [
      ...(body.current?.querySelectorAll<HTMLButtonElement>('button') ?? []),
    ]
    const at = buttons.indexOf(event.target as HTMLButtonElement)
    const next = {
      ArrowDown: at + 1,
      ArrowUp: at - 1,
      PageDown: at + 10,
      PageUp: at - 10,
      Home: 0,
      End: buttons.length - 1,
    }[event.key]
    if (at < 0 || next === undefined) return
    event.preventDefault()
    buttons[Math.min(Math.max(next, 0), buttons.length - 1)].focus()
  }

  const header = (key: SortKey, label: string) => {
    const active = sort.key === key
    const Arrow = sort.descending ? ArrowDown : ArrowUp
    return (
      <th
        scope="col"
        aria-sort={
          active ? (sort.descending ? 'descending' : 'ascending') : 'none'
        }
        className={cn('p-0 font-medium', key === 'relations' && 'text-end')}
      >
        <button
          type="button"
          className="inline-flex min-h-[var(--control-height)] items-center gap-space-2xs rounded-radius-sm px-space-sm focus-ring-inset hover:text-fg"
          onClick={() => sortBy(key)}
        >
          {label}
          <Arrow
            aria-hidden="true"
            className={cn('size-icon-xs', !active && 'invisible')}
          />
        </button>
      </th>
    )
  }

  return (
    <section className="kg-panel kg-list" aria-labelledby={titleId}>
      <header className="flex shrink-0 items-center gap-space-sm py-space-xs pr-space-xs pl-space-md">
        <h2 id={titleId} className="min-w-0 flex-1 text-sm font-semibold">
          {t('knowledge.graph.list.title')}
          <span className="ml-space-sm text-xs font-normal text-fg-subtle tabular-nums">
            {rows.length < index.nodes.size
              ? t('knowledge.graph.list.someShown', {
                  count: rows.length,
                  total: index.nodes.size,
                })
              : rows.length.toLocaleString()}
          </span>
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label={t('knowledge.graph.list.close')}
        >
          <X className="size-icon-sm" aria-hidden="true" />
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-space-sm pb-space-sm">
        {rows.length ? (
          <table className="kg-entities w-full table-fixed text-sm">
            <colgroup>
              <col />
              <col className="w-20" />
            </colgroup>
            <thead className="sticky top-0 bg-surface text-left text-xs text-fg-subtle">
              <tr>
                {header('name', t('knowledge.graph.list.name'))}
                {header('relations', t('knowledge.graph.list.relations'))}
              </tr>
            </thead>
            {/* The keys arrive from the buttons in the rows. */}
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
            <tbody ref={body} onKeyDown={move}>
              {rows.map(({ node, relations }) => (
                <tr
                  key={node.id}
                  className="kg-entity"
                  data-selected={node.id === selectedId || undefined}
                >
                  <td className="p-0">
                    <button
                      type="button"
                      data-entity={node.id}
                      tabIndex={node.id === tabStop ? 0 : -1}
                      aria-current={node.id === selectedId || undefined}
                      className="flex min-h-[var(--control-height)] w-full items-center gap-space-sm rounded-radius-md px-space-sm text-start focus-ring-inset"
                      onFocus={() => setStop(node.id)}
                      onClick={() => onSelect(node.id)}
                    >
                      <TypeGlyph look={looks.get(node.type)} />
                      <span className="min-w-0 truncate" title={node.label}>
                        {node.label}
                      </span>
                      <span className="sr-only">{typeName(node.type)}</span>
                    </button>
                  </td>
                  <td className="px-space-sm text-end text-fg-muted tabular-nums">
                    {relations.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="p-space-md text-center text-sm text-fg-subtle">
            {t('knowledge.graph.list.empty')}
          </p>
        )}
      </div>
    </section>
  )
}
