import { useState, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Command } from '@/components/ui/command'
import { Kbd } from '@/components/ui/kbd'
import {
  bestConnected,
  degreeOf,
  searchEntities,
  type GraphIndex,
} from '../graph-index'
import { typeName } from '../graph-text'
import type { TypeLook } from './graph-node-colors'
import { TypeGlyph } from './type-glyph'

const RESULTS = 20
const SUGGESTIONS = 5

interface GraphSearchProps {
  ref?: Ref<HTMLInputElement>
  index: GraphIndex
  looks: ReadonlyMap<string, TypeLook>
  actions: ReactNode
  describedBy: string | undefined
  onPick: (id: string) => void
  /** Escape on an empty field: back to the graph. */
  onLeave: () => void
}

/** Finds an entity by name. The results take their place under the field, not
 * in a popup, so they are there in full screen as well. */
export function GraphSearch({
  ref,
  index,
  looks,
  actions,
  describedBy,
  onPick,
  onLeave,
}: GraphSearchProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(false)
  const searching = query.trim() !== ''
  const found = !active
    ? []
    : searching
      ? searchEntities(index, query, RESULTS)
      : bestConnected(index, SUGGESTIONS)
  const open = active && (searching || found.length > 0)

  return (
    <search
      className="kg-card kg-search"
      data-open={open || undefined}
      onFocus={(event) => {
        if (event.target instanceof HTMLInputElement) setActive(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(false)
      }}
    >
      <Command
        groups={[
          {
            id: 'entities',
            heading: searching
              ? undefined
              : t('knowledge.graph.search.suggestions'),
            items: found.map((node) => ({ value: node.id, node })),
          },
        ]}
        searchValue={query}
        onSearchChange={(value) => {
          setQuery(value)
          setActive(true)
        }}
        input={{
          ref,
          placeholder: t('knowledge.graph.search.placeholder'),
          'aria-describedby': describedBy,
          onKeyDown: (event) => {
            if (event.key !== 'Escape') return
            // Not further up: there it closes the details.
            event.preventDefault()
            event.stopPropagation()
            if (query) setQuery('')
            else onLeave()
          },
        }}
        actions={
          <>
            {!active && (
              <Kbd aria-hidden="true" className="pointer-events-none">
                /
              </Kbd>
            )}
            {actions}
          </>
        }
        onSelect={({ node }) => {
          setQuery('')
          setActive(false)
          onPick(node.id)
        }}
        empty={
          open
            ? t(
                index.partial
                  ? 'knowledge.graph.search.emptyPartial'
                  : 'knowledge.graph.search.empty',
                { query: query.trim() },
              )
            : null
        }
      >
        {({ node }) => (
          <>
            <TypeGlyph look={looks.get(node.type)} />
            <span className="min-w-0 flex-1 truncate">{node.label}</span>
            <span className="max-w-24 truncate text-xs text-fg-subtle">
              {searching
                ? typeName(node.type) || t('knowledge.graph.legend.untyped')
                : t('knowledge.graph.relationCount', {
                    count: degreeOf(index, node.id),
                  })}
            </span>
          </>
        )}
      </Command>
    </search>
  )
}
