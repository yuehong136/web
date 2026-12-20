import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Layers, Lock, PenLine, Plus, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ASSET_DRAG, CLIP_DRAG, useActions } from './actions'
import { Tool, useText } from './common'
import { useReorder } from './filmstrip'
import { Poster, useVisible } from './media'
import { useDesk, useSession, useTimeline } from './session'
import { appendShots, timecode, type Segment } from './timeline'

function ShotCard({ item }: { item: Segment }) {
  const space = useSession()
  const { store, library } = space
  const { ref, visible } = useVisible<HTMLElement>('200px')
  const tx = useText()
  const actions = useActions()
  const focused = useDesk((s) => s.focus === item.clip.id)
  const move = useReorder()
  const { clip, shot, asset, start, index } = item
  function open() {
    const s = store.getState()
    s.move(start, clip.id)
    s.inspect('properties', true)
  }
  return (
    <article
      ref={ref}
      className="cs-card"
      data-current={focused}
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes(CLIP_DRAG) ||
          e.dataTransfer.types.includes(ASSET_DRAG)
        )
          e.preventDefault()
      }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(CLIP_DRAG)
        const candidate = library.get(e.dataTransfer.getData(ASSET_DRAG))
        if (id) move(id, index)
        else if (candidate) actions.audition(candidate, clip.id)
      }}
    >
      <button
        type="button"
        draggable={!clip.locked}
        className="cs-card-main"
        aria-label={shot.title}
        onClick={open}
        onDoubleClick={() => {
          open()
          store.getState().setView('cut')
        }}
        onDragStart={(e) => {
          e.dataTransfer.setData(CLIP_DRAG, clip.id)
          e.dataTransfer.effectAllowed = 'move'
        }}
      >
        <div className="cs-frame">
          {visible && asset ? (
            <Poster space={space} asset={asset} />
          ) : (
            !asset && <span>{tx('slate')}</span>
          )}
          <code className="cs-badge">{String(index + 1).padStart(2, '0')}</code>
          <code className="cs-badge">{timecode(clip.frames).slice(3)}</code>
        </div>
        <strong>{shot.title}</strong>
        <p>{shot.note || shot.scene || tx('describe')}</p>
      </button>
      <div className="cs-line">
        {clip.locked && <Lock />}
        <span className="truncate">{shot.scene || timecode(start)}</span>
        {shot.takes.length > 1 && (
          <>
            <Layers />
            {shot.takes.length}
          </>
        )}
        <Tool label={tx('edit') + ' ' + shot.title} onClick={open}>
          <PenLine />
        </Tool>
      </div>
    </article>
  )
}

// Measure each row after responsive column changes. Only the active window owns
// previews and pointer targets. The layout keeps the selected shot in view.
function LargeBoard({
  items,
  filtered,
}: {
  items: Segment[]
  filtered: boolean
}) {
  // TanStack's instance is stable while its visible range is mutable.
  'use no memo'
  const scroll = useRef<HTMLDivElement>(null)
  const [columns, setColumns] = useState(3)
  const focus = useDesk((s) => s.focus)
  const selected = items.findIndex((i) => i.clip.id === focus)
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const rem =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const gap = parseFloat(getComputedStyle(el).columnGap) || rem
      setColumns(
        Math.max(
          1,
          Math.floor((entry.contentRect.width + gap) / (14 * rem + gap)),
        ),
      )
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  // eslint-disable-next-line react-hooks/incompatible-library -- This non-memoized owner consumes the mutable range locally, never passing it to memoized children.
  const rows = useVirtualizer({
    count: Math.ceil(items.length / columns),
    getScrollElement: () => scroll.current,
    estimateSize: () => 282,
    overscan: 2,
    useFlushSync: false,
    directDomUpdates: true,
    initialRect: { width: 900, height: 600 },
  })
  useLayoutEffect(() => {
    rows.measure()
  }, [columns, rows])
  useLayoutEffect(() => {
    if (selected >= 0 && !filtered)
      rows.scrollToIndex(Math.floor(selected / columns), { align: 'auto' })
    else rows.scrollToOffset(0)
  }, [selected, columns, rows, filtered, items.length])
  return (
    <div ref={scroll} className="cs-shot-window">
      <div className="cs-shot-size" ref={rows.containerRef}>
        {rows.getVirtualItems().map((row) => (
          <div
            className="cs-cards"
            key={row.key}
            data-index={row.index}
            ref={rows.measureElement}
            style={{
              gridTemplateColumns: 'repeat(' + columns + ',minmax(0,1fr))',
            }}
          >
            {items
              .slice(row.index * columns, (row.index + 1) * columns)
              .map((item) => (
                <ShotCard key={item.clip.id} item={item} />
              ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function Storyboard() {
  const { store, caps } = useSession()
  const tx = useText()
  const clock = useTimeline()
  const [filter, setFilter] = useState('')
  const needle = filter.trim().toLocaleLowerCase()
  const items = useMemo(() => {
    if (!needle) return clock.video
    if (/^#\d+$/.test(needle)) {
      const shot = clock.video[Number(needle.slice(1)) - 1]
      return shot ? [shot] : []
    }
    return clock.video.filter(({ shot, index }) =>
      [shot.title, shot.scene, shot.note, String(index + 1)]
        .join(' ')
        .toLocaleLowerCase()
        .includes(needle),
    )
  }, [clock.video, needle])
  function add() {
    const s = store.getState()
    if (
      s.edit((doc) =>
        appendShots(doc, [
          { title: tx('newCard', { n: doc.clips.length + 1 }) },
        ]),
      )
    )
      s.inspect('properties', true)
  }
  return (
    <div className="cs-story">
      <div className="cs-line">
        <Input
          inputSize="sm"
          type="search"
          aria-label={tx('searchShots')}
          placeholder={tx('shotSearchHint')}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.nativeEvent.isComposing &&
              items.length === 1
            ) {
              const s = store.getState()
              s.move(items[0].start, items[0].clip.id)
              s.inspect('properties', true)
            }
          }}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Button variant="outline" size="sm" onClick={add}>
          <Plus />
          {tx('addShot')}
        </Button>
        <output className="cs-muted">{tx('shots', { n: items.length })}</output>
      </div>
      {!clock.video.length ? (
        <div className="cs-empty-stage">
          <strong>{tx('emptyStory')}</strong>
          <span>{tx('emptyStoryHint')}</span>
          {caps.planner && (
            <Button
              size="sm"
              onClick={() => store.getState().inspect('agent', true)}
            >
              <Sparkles />
              {tx('startAgent')}
            </Button>
          )}
        </div>
      ) : !items.length ? (
        <p className="cs-muted">{tx('noMatch')}</p>
      ) : items.length > 24 ? (
        <LargeBoard items={items} filtered={!!needle} />
      ) : (
        <div className="cs-cards">
          {items.map((item) => (
            <ShotCard key={item.clip.id} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}
