import { useLayoutEffect, useRef, useState } from 'react'
import {
  Aperture,
  ArrowDownToLine,
  Film,
  ImagePlus,
  Library,
  Plus,
  ScanLine,
  Search,
  Sparkles,
  Type,
  Users,
  WandSparkles,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { SkillCamera, SkillRecipe } from '@/api/creative-recipes'
import { Tool, useText } from './common'
import { Poster, useVisible } from './media'
import { useSetup } from './shoot-store'
import { useSession } from './session'
import { compatible, type Entry, toolLabels } from './skill-model'
import { type Shelf } from './use-skills'

export const toolIcons = {
  'camera/1': Aperture,
  'title/1': Type,
  'choreo/1': WandSparkles,
  'look/1': ImagePlus,
  'ideas/1': Sparkles,
  'animate/1': Film,
}
export type ShelfGroup = 'skCurrent' | 'skMine' | 'skTeam' | 'skRetired'

function Framing({ recipe }: { recipe: SkillCamera }) {
  const [first] = recipe.points,
    last = recipe.points[recipe.points.length - 1]
  const rect = (k: typeof first) => {
    const scale = 100 / k.zoom
    return {
      x: ((1 - scale) * k.x) / 10,
      y: ((1 - scale) * k.y) / 10,
      width: 100 * scale,
      height: 100 * scale,
    }
  }
  const start = rect(first),
    end = rect(last)
  return (
    <svg viewBox="-4 -6 108 112" preserveAspectRatio="none">
      <rect
        {...start}
        fill="none"
        stroke="currentColor"
        strokeDasharray="3 3"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <rect
        {...end}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1={start.x + start.width / 2}
        y1={start.y + start.height / 2}
        x2={end.x + end.width / 2}
        y2={end.y + end.height / 2}
        stroke="currentColor"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
export function SkillArt({ recipe }: { recipe: SkillRecipe }) {
  const session = useSession(),
    source = useSetup((s) => s.source)
  const { ref, visible } = useVisible<HTMLSpanElement>()
  const Icon = toolIcons[recipe.tool]
  return (
    <span
      ref={ref}
      className="sk-art"
      data-kind={recipe.tool}
      aria-hidden="true"
    >
      {recipe.tool === 'camera/1' && source.asset && visible ? (
        <>
          <Poster space={session} asset={source.asset} />
          <Framing recipe={recipe} />
        </>
      ) : (
        <Icon />
      )}
    </span>
  )
}

export function SkillPicker({
  entries,
  selected,
  choose,
  group,
  setGroup,
  create,
  importFile,
  shelf,
  busy,
}: {
  entries: Entry[]
  selected?: string
  choose: (entry: Entry) => void
  group: ShelfGroup
  setGroup: (v: ShelfGroup) => void
  create: () => void
  importFile: () => void
  shelf: Shelf
  busy: boolean
}) {
  const tx = useText()
  const [query, search] = useState('')
  const [expanded, expand] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const searching = expanded || !!query
  useLayoutEffect(() => {
    if (expanded) field.current?.focus()
  }, [expanded])
  function resetSearch() {
    search('')
    expand(false)
    trigger.current?.focus()
  }
  const source = useSetup((s) => s.source)
  const term = query.trim().toLocaleLowerCase()
  const filtered = entries.filter(({ card, package: p }) => {
    if (
      ![p.title, tx(toolLabels[p.recipe.tool])].some((label) =>
        label.toLocaleLowerCase().includes(term),
      )
    )
      return false
    if (group === 'skRetired') return card?.visibility === 'retired'
    if (card?.visibility === 'retired') return false
    if (group === 'skMine') return card?.mine
    if (group === 'skTeam') return card?.visibility === 'team'
    return compatible(p.recipe, source)
  })
  const tabs: ShelfGroup[] = ['skCurrent', 'skMine', 'skTeam', 'skRetired']
  return (
    <aside
      className="sk-library"
      aria-label={tx('skLibrary')}
      data-searching={searching}
    >
      <div className="sk-library-head">
        <strong>
          <Library />
          {tx('skLibrary')}
        </strong>
        <div className="sk-find">
          <Input
            leftIcon={<Search aria-hidden="true" />}
            ref={field}
            inputSize="sm"
            onKeyDown={(e) => {
              if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
              e.stopPropagation()
              e.preventDefault()
              resetSearch()
            }}
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder={tx('skFind')}
            aria-label={tx('skFind')}
          />
        </div>
        <div className="cs-row">
          <span className="sk-find-action">
            <Tool
              ref={trigger}
              label={tx(searching ? 'close' : 'skFind')}
              aria-expanded={searching}
              onClick={() => (searching ? resetSearch() : expand(true))}
            >
              {searching ? <X /> : <Search />}
            </Tool>
          </span>
          <Tool label={tx('skImport')} disabled={busy} onClick={importFile}>
            <ArrowDownToLine />
          </Tool>
          <Tool label={tx('skNew')} disabled={busy} onClick={create}>
            <Plus />
          </Tool>
        </div>
      </div>
      <SegmentedControl<ShelfGroup>
        itemClassName="px-space-xs text-xs"
        value={group}
        aria-label={tx('skAll')}
        size="sm"
        options={tabs.map((value) => ({ value, label: tx(value) }))}
        onValueChange={(v) => {
          search('')
          expand(false)
          setGroup(v)
        }}
      />
      <div className="sk-cards">
        {filtered.map((entry) => {
          const { recipe, title } = entry.package
          const tag = entry.needsBinding
            ? 'skNeedsModel'
            : !compatible(recipe, source)
              ? recipe.tool === 'title/1'
                ? 'skRequiredLayer'
                : recipe.tool === 'ideas/1' || recipe.tool === 'look/1'
                  ? 'skRequiredPicture'
                  : 'skRequiredClip'
              : toolLabels[recipe.tool]
          return (
            <button
              type="button"
              className="sk-card"
              data-key={entry.id}
              aria-label={tx('skPick', { name: title })}
              aria-pressed={selected === entry.id}
              title={title + ' · ' + tx(tag)}
              key={entry.id}
              disabled={busy}
              onClick={(e) => {
                choose(entry)
                e.currentTarget.scrollIntoView({
                  block: 'nearest',
                  inline: 'nearest',
                })
              }}
            >
              <SkillArt recipe={recipe} />
              <span>
                <strong>{title}</strong>
                <small>{tx(tag)}</small>
              </span>
              {entry.card?.visibility === 'team' ? (
                <Users aria-label={tx('skTeam')} />
              ) : entry.card ? (
                <code>{tx('lookRevShort', { n: entry.card.number })}</code>
              ) : null}
            </button>
          )
        })}
        {!filtered.length && (
          <div className="sk-missing">
            <ScanLine />
            {tx('skNone')}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                resetSearch()
                setGroup('skCurrent')
              }}
            >
              {tx('skReset')}
            </Button>
          </div>
        )}
        {shelf.hasNextPage && (
          <Button
            size="sm"
            variant="ghost"
            loading={shelf.isFetchingNextPage}
            onClick={() => void shelf.fetchNextPage()}
          >
            {tx('skMore')}
          </Button>
        )}
      </div>
    </aside>
  )
}
