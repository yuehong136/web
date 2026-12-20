import { useDeferredValue, useState } from 'react'
import { StudioList } from './studio-list'
import {
  AlertTriangle,
  Captions,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  ListTree,
  LockKeyhole,
  Search,
  WandSparkles,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tool, useText } from './common'
import { Poster, useVisible } from './media'
import { useSession } from './session'
import {
  sceneHit,
  MatchText,
  type SceneHit,
  openHit,
  confirmHit,
} from './scene-search'
import { groupShots, type Block, type Tree } from './scene-tree'
import { FPS, timecode, type Segment } from './timeline'

export const ordinal = (i: number) => String(i + 1).padStart(2, '0')
export function durationText(frames: number) {
  return timecode(frames).slice(frames >= 60 * FPS ? 3 : 6)
}

export function ScenePoster({
  item,
  eager = false,
}: {
  item: Segment
  eager?: boolean
}) {
  const space = useSession()
  const { visible, ref } = useVisible<HTMLSpanElement>()
  return (
    <span className="cs-seq-photo" ref={eager ? undefined : ref}>
      {item.asset ? (
        (eager || visible) && <Poster space={space} asset={item.asset} />
      ) : (
        <Clapperboard />
      )}
    </span>
  )
}

export function Organize({ first = false }: { first?: boolean }) {
  const { store } = useSession()
  const tx = useText()
  return (
    <Button
      size="sm"
      variant={first ? 'default' : 'outline'}
      onClick={() => {
        store.getState().edit((doc) => ({
          document: groupShots(doc, (n) => tx('episodeN', { n })),
        }))
        store.setState({ mobile: null })
      }}
    >
      <WandSparkles />
      {tx(first ? 'sceneOrganize' : 'groupUnassigned')}
    </Button>
  )
}

function Entry({
  block,
  current,
  tree,
  number,
  hit,
}: {
  hit?: SceneHit
  block: Block
  current: boolean
  tree: Tree
  number: number
}) {
  const tx = useText()
  const { store } = useSession()

  const risk = block.items.filter((item) => tree.risks.has(item.clip.id)).length
  const length = block.items.reduce(
    (n, item) => n + (item.clip.script?.lines.length ?? 0),
    0,
  )
  const head = hit?.item ?? block.items[0]
  const frame = hit?.frame ?? block.start
  return (
    <button
      type="button"
      title={hit?.text ?? block.scene?.title}
      aria-current={current ? 'true' : undefined}
      className="cs-seq-entry"
      onClick={() => {
        if (hit) return openHit(store, hit)
        store.getState().move(frame, head.clip.id)
        store.setState({ mobile: null })
      }}
    >
      {/* The virtual list already limits the mounted rows. */}
      <ScenePoster item={head} eager />
      <span>
        <strong>
          <code>{ordinal(number)}</code>
          {block.scene?.title || tx('noScene')}
        </strong>
        {hit && (hit.line || hit.text !== block.scene?.title) && (
          <span className="cs-hit-text">
            <MatchText hit={hit} />
          </span>
        )}
        <small>
          <code>{timecode(frame).slice(3)}</code>
          <span>
            {hit
              ? tx('lineThis', { n: head.index + 1 })
              : tx('unitShots', { n: block.items.length })}
          </span>
          {!!length && <Captions aria-label={tx('unitLines', { n: length })} />}
          {!!risk && (
            <AlertTriangle
              className="cs-seq-warn"
              aria-label={tx('sceneRiskCount', { n: risk })}
            />
          )}
          {head.clip.locked && (
            <LockKeyhole aria-label={tx('sceneClipLocked')} />
          )}
        </small>
      </span>
    </button>
  )
}

export function SceneIndex({
  tree,
  current,
  compact,
}: {
  tree: Tree
  current?: Block
  compact: boolean
}) {
  const tx = useText()
  const { store } = useSession()
  const [word, filter] = useState('')
  const query = useDeferredValue(word.trim().toLocaleLowerCase())
  const [flagged, only] = useState(false)
  const [collapsed, toggle] = useState<string[]>([])
  const canGroup = tree.blocks.some(
    (b) => !b.scene && b.items.some((s) => !s.clip.locked),
  )
  const sections = tree.chapters
    .map(({ episode, blocks }) => ({
      episode,
      blocks: blocks.flatMap((block, index) => {
        if (flagged && !block.items.some((s) => tree.risks.has(s.clip.id)))
          return []
        const hit = query ? sceneHit(block, query) : undefined
        return query && !hit ? [] : [{ block, index, hit }]
      }),
    }))
    .filter((g) => g.blocks.length)
  type Row = { id: string } & (
    | { block: Block; index: number; hit?: SceneHit }
    | { title: string; total: number; closed: boolean }
  )
  const rows: Row[] = []
  for (const { episode, blocks } of sections) {
    const id = 'episode-' + (episode?.id ?? blocks[0].block.id)
    const closed = collapsed.includes(id)
    rows.push({
      id,
      closed,
      title: episode?.title || tx('noScene'),
      total: blocks.length,
    })
    if (!closed)
      for (const item of blocks) rows.push({ id: item.block.id, ...item })
  }
  return (
    <nav className="cs-seq-nav" aria-label={tx('sceneIndex')}>
      <div className="cs-line">
        <ListTree />
        <strong>{tx('sceneIndex')}</strong>
        <small>{tx('sceneCount', { n: tree.scenes.size })}</small>
        {compact && (
          <Tool
            label={tx('close')}
            onClick={() => store.setState({ mobile: null })}
          >
            <X />
          </Tool>
        )}
      </div>
      <div className="cs-seq-search">
        <Search />
        <Input
          type="search"
          style={{ paddingInlineStart: '1.95rem', fontSize: 'var(--text-xs)' }}
          value={word}
          onChange={(e) => filter(e.target.value)}
          onKeyDown={(e) => {
            const row = rows[1]
            if (
              rows.length === 2 &&
              'block' in row &&
              row.hit &&
              confirmHit(e, query)
            )
              openHit(store, row.hit)
          }}
          placeholder={tx('sceneFilter')}
          aria-label={tx('sceneFilter')}
        />
      </div>
      {(flagged || !!tree.risks.size) && (
        <Button
          size="sm"
          variant={flagged ? 'secondary' : 'ghost'}
          aria-pressed={flagged}
          aria-label={tx('sceneOnlyRisks')}
          onClick={() => only(!flagged)}
        >
          <AlertTriangle className="cs-seq-warn" />
          {tx('sceneRiskCount', { n: tree.risks.size })}
        </Button>
      )}
      {rows.length ? (
        <StudioList
          className="cs-seq-scroll"
          count={rows.length}
          label={tx('sceneIndex')}
          estimate={64}
          active={rows.findIndex((r) => r.id === current?.id)}
          rowKey={(i) => rows[i].id}
          reset={query + ':' + flagged}
          navigate
        >
          {(i) => {
            const row = rows[i]
            if ('block' in row)
              return (
                <Entry
                  block={row.block}
                  current={row.id === current?.id}
                  tree={tree}
                  number={row.index}
                  hit={row.hit}
                />
              )
            const { id, title, total, closed } = row
            return (
              <button
                className="cs-seq-episode"
                aria-expanded={!closed}
                title={title}
                onClick={() =>
                  toggle(
                    closed
                      ? collapsed.filter((x) => x !== id)
                      : [...collapsed, id],
                  )
                }
                type="button"
              >
                {closed ? <ChevronRight /> : <ChevronDown />}
                <strong>{title}</strong>
                <small>{tx('sceneCount', { n: total })}</small>
              </button>
            )
          }}
        </StudioList>
      ) : (
        <p className="cs-muted">{tx('sceneNoMatch')}</p>
      )}
      {canGroup && tree.scenes.size > 0 && <Organize />}
    </nav>
  )
}
