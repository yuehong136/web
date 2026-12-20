import { ScenePager } from './scene-pager'
import {
  useDeferredValue,
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
} from 'react'
import {
  Clapperboard,
  FileSearch,
  Images,
  LayoutGrid,
  Mic2,
  Play,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { SceneVideo } from './scene-video'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { newId } from '@/api/creative'
import {
  TARGET_LIMIT as LIMIT,
  type SceneRun,
  type RunMode,
} from '@/api/creative-runs'
import { Tool, useText } from './common'
import { useDesk, useSession } from './session'
import { timecode, type Segment } from './timeline'
import { isDirty, type ScenePane } from './desk'
import { TICK, secs } from './dialogue-clock'
import { ScenePoster, ordinal } from './scene-index'
import type { Tree, Block } from './scene-tree'
import {
  confirmHit,
  openHit,
  MatchText,
  sceneHit,
  type SceneHit,
} from './scene-search'
import {
  overviewFilters,
  overviewOf,
  overviewScope,
  visibleScenes,
  type SceneCard,
} from './scene-overview-index'
import styles from './scene-overview.css?inline'

type Props = { tree: Tree; block: Block; runs?: SceneRun[] }
type Jump = (
  item: Segment,
  pane: ScenePane,
  line?: { id: string; start: number },
) => void
const PAGE = 48

function Card({
  card,
  hit,
  current,
  picked,
  disabled,
  select,
  jump,
  close,
}: {
  card: SceneCard
  hit?: SceneHit
  current: boolean
  picked: boolean
  disabled: boolean
  select: (on: boolean) => void
  jump: Jump
  close: () => void
}) {
  const tx = useText()
  const { block, risks, missing, lines, gaps, preview } = card
  const first = block.items[0]
  const title = block.scene?.title ?? tx('noScene')
  const line = card.editable[0] ?? missing[0] ?? lines[0]
  const [playing, play] = useState(false)
  const excerpt =
    block.scene?.note.trim() || lines[0]?.line.text || first.shot.note.trim()
  const time = timecode(hit?.frame ?? block.start)
  const open = () =>
    jump(hit?.item ?? first, hit?.line ? 'sceneLines' : 'sceneShots', hit?.line)
  return (
    <article
      className="cs-overview-card"
      data-picked={picked}
      aria-current={current ? 'true' : undefined}
    >
      <div className="cs-overview-cover">
        <button
          type="button"
          aria-label={tx('overviewJump', { name: title })}
          onClick={open}
        >
          <ScenePoster
            item={hit?.item ?? block.items.find((i) => i.asset) ?? first}
          />
          <code>{time.startsWith('00:') ? time.slice(3) : time}</code>
          <span>
            {tx('lineDuration', { n: secs((block.end - block.start) * TICK) })}
          </span>
        </button>
        {block.scene && (
          <Checkbox
            style={{ width: '1.5rem', height: '1.5rem' }}
            checked={picked}
            disabled={disabled}
            aria-label={tx('overviewPick', { name: title })}
            onCheckedChange={(checked) => select(checked === true)}
          />
        )}
        {preview && (
          <button
            className="cs-overview-play"
            type="button"
            title={tx('overviewRendered')}
            aria-label={tx('overviewWatch', { name: title })}
            onClick={() => play(true)}
          >
            <Play />
            {tx('play')}
          </button>
        )}
        {playing && preview && (
          <SceneVideo
            {...preview}
            items={block.items}
            name={title}
            close={() => play(false)}
            onEdit={close}
          />
        )}
      </div>
      <div className="cs-overview-detail">
        <div className="cs-overview-caption">
          <span title={block.episode?.title}>
            {block.episode?.title ?? tx('noScene')}
          </span>
          <code>{ordinal(card.ordinal)}</code>
          {current && <em>{tx('overviewHere')}</em>}
        </div>
        <strong title={title}>{title}</strong>
        {hit ? (
          <button
            type="button"
            className="cs-hit-text"
            onClick={open}
            title={hit.text}
            aria-label={tx('lineJump', {
              n: hit.item.index + 1,
              text: hit.text,
            })}
          >
            {tx('lineThis', { n: hit.item.index + 1 })} ·{' '}
            <MatchText hit={hit} />
          </button>
        ) : (
          excerpt && <p title={excerpt}>{excerpt}</p>
        )}
        <div className="cs-overview-tools">
          <button type="button" onClick={() => jump(first, 'sceneShots')}>
            <Clapperboard />
            {tx('unitShots', { n: block.items.length })}
          </button>
          {line && (
            <button
              type="button"
              data-risk={!!missing.length}
              aria-label={tx('overviewLines', {
                done: lines.length - missing.length,
                n: lines.length,
              })}
              title={tx('overviewLines', {
                done: lines.length - missing.length,
                n: lines.length,
              })}
              onClick={() => jump(line.item, 'sceneLines', line.line)}
            >
              <Mic2 />
              {lines.length - missing.length}/{lines.length}
            </button>
          )}
          {!!gaps.length && (
            <button
              type="button"
              data-risk="true"
              onClick={() => jump(gaps[0], 'sceneShots')}
            >
              <Images />
              {tx('overviewMissing', { n: gaps.length })}
            </button>
          )}
          {!!risks.length && (
            <button
              type="button"
              data-risk="true"
              onClick={() => jump(risks[0], 'sceneRoles')}
            >
              <TriangleAlert />
              {tx('sceneRiskCount', { n: risks.length })}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

function Overview({ tree, block, runs, close }: Props & { close: () => void }) {
  const tx = useText(),
    { store } = useSession()
  const revision = useDesk((s) => (isDirty(s) ? undefined : s.base.id))
  const cards = useMemo(
    () => overviewOf(tree, runs, revision),
    [tree, runs, revision],
  )
  const [filter, choose] =
    useState<(typeof overviewFilters)[number]>('overviewAll')
  const [key, write] = useState('')
  const [page, turn] = useState(() =>
    Math.max(0, Math.floor(tree.blocks.indexOf(block) / PAGE)),
  )
  const [picked, select] = useState(() => new Set<string>())
  const [episode, setEpisode] = useState('all')
  const [selectedOnly, showSelected] = useState(false)
  const search = key.trim().toLocaleLowerCase()
  const query = useDeferredValue(search)
  const results = useMemo(
    () =>
      cards.filter(
        (c) =>
          (episode === 'all' || String(c.group) === episode) &&
          (!query || sceneHit(c.block, query)),
      ),
    [cards, episode, query],
  )
  const only = selectedOnly && picked.size > 0
  const matching = only
    ? cards.filter((c) => picked.has(c.block.id))
    : visibleScenes(results, filter)
  const total = Math.ceil(matching.length / PAGE)
  const number = Math.max(0, Math.min(page, total - 1))
  const grid = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const body = grid.current?.parentElement
    if (body) body.scrollTop = 0
  }, [episode, filter, number, query, only])
  const visible = matching.slice(number * PAGE, (number + 1) * PAGE)
  const hidden =
    picked.size - visible.filter((c) => picked.has(c.block.id)).length
  function resetPage() {
    showSelected(false)
    turn(0)
  }
  const available = matching.filter(
    (c) => c.block.scene && !picked.has(c.block.id),
  )
  const { scenes, voice } = overviewScope(cards, picked)
  function add(rows: SceneCard[]) {
    const next = new Set(picked)
    for (const c of rows) {
      if (next.size >= LIMIT) break
      if (c.block.scene) next.add(c.block.id)
    }
    select(next)
  }
  const jump: Jump = (item, pane, line) => {
    close()
    store
      .getState()
      .move(item.start + Math.floor((line?.start ?? 0) / TICK), item.clip.id)
    store.setState({
      scenePane: pane,
      sceneLine: line?.id ?? null,
      mobile: null,
    })
  }
  const run = (mode: RunMode) => {
    const targets = mode === 'voice' ? voice : scenes
    if (!targets.length || targets.length > LIMIT) return
    close()
    store.setState({
      scenePane: 'sceneRuns',
      mobile: null,
      sceneTask: { mode, targets, request: newId() },
    })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        size="3xl"
        modal
        className={
          cards.length <= 3
            ? 'cs-overview-modal cs-overview-short'
            : 'cs-overview-modal'
        }
      >
        <style>{styles}</style>
        <DialogHeader className="cs-overview-head">
          <DialogTitle>{tx('overview')}</DialogTitle>
          {tree.chapters.length > 1 && (
            <div className="cs-overview-episode">
              <SelectWithSearch
                variant="compact"
                value={episode}
                ariaLabel={tx('overviewFilter')}
                onChange={(v) => {
                  setEpisode(v)
                  resetPage()
                }}
                options={[
                  { label: tx('overviewEpisodes'), value: 'all' },
                  ...tree.chapters.map((c, i) => ({
                    label: c.episode?.title ?? tx('noScene'),
                    value: String(i),
                  })),
                ]}
              />
            </div>
          )}
          <span>
            {tx('sceneCount', { n: tree.scenes.size })} ·{' '}
            {tx('unitShots', { n: tree.locate.size })} ·{' '}
            <code>{timecode(tree.blocks.at(-1)?.end ?? 0)}</code>
          </span>
        </DialogHeader>
        <div className="cs-overview-actions">
          <Input
            leftIcon={<Search />}
            inputSize="sm"
            type="search"
            value={key}
            onKeyDown={(e) => {
              if (matching.length !== 1 || picked.size || !confirmHit(e, query))
                return
              const hit = sceneHit(matching[0].block, query)
              if (hit) {
                close()
                openHit(store, hit)
              }
            }}
            aria-label={tx('sceneFilter')}
            placeholder={tx('sceneFilter')}
            onChange={(e) => {
              write(e.target.value)
              resetPage()
            }}
          />
          <div className="cs-overview-filters">
            {overviewFilters.map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={!only && filter === kind}
                onClick={() => {
                  choose(kind)
                  resetPage()
                }}
              >
                {tx(kind)} <span>{visibleScenes(results, kind).length}</span>
              </button>
            ))}
          </div>
          <Button
            size="sm"
            variant="ghost"
            disabled={
              query !== search || !available.length || scenes.length === LIMIT
            }
            onClick={() => add(available)}
          >
            {tx(
              available.length + scenes.length > LIMIT
                ? 'overviewBatch'
                : 'overviewSelect',
              { n: LIMIT - scenes.length },
            )}
          </Button>
        </div>
        <DialogBody className="cs-overview-body">
          {!visible.length && (
            <div className="cs-overview-empty">
              <Search />
              <p>{tx('sceneNoMatch')}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEpisode('all')
                  choose('overviewAll')
                  write('')
                  resetPage()
                }}
              >
                {tx('overviewReset')}
              </Button>
            </div>
          )}
          <div ref={grid} className="cs-overview-grid">
            {visible.map((card) => (
              <Card
                key={card.block.id}
                card={card}
                hit={!only && query ? sceneHit(card.block, query) : undefined}
                current={card.block.id === block.id}
                picked={picked.has(card.block.id)}
                disabled={!picked.has(card.block.id) && scenes.length === LIMIT}
                close={close}
                jump={jump}
                select={(on) => {
                  const next = new Set(picked)
                  if (on) next.add(card.block.id)
                  else next.delete(card.block.id)
                  if (!next.size) showSelected(false)
                  select(next)
                }}
              />
            ))}
          </div>
        </DialogBody>
        <DialogFooter className="cs-overview-foot">
          <ScenePager pages={total} index={number} turn={turn} />
          {scenes.length ? (
            <>
              <div>
                <output>{tx('overviewSelected', { n: scenes.length })}</output>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-pressed={only}
                  onClick={() => {
                    showSelected(!only)
                    turn(0)
                  }}
                >
                  {tx(only ? 'overviewReturn' : 'overviewOnly')}
                </Button>
                <Tool
                  label={tx('scopeClear')}
                  onClick={() => {
                    select(new Set())
                    showSelected(false)
                  }}
                >
                  <X />
                </Tool>
              </div>
              {hidden > 0 && (
                <small>
                  <output>{tx('overviewHidden', { n: hidden })}</output>
                </small>
              )}
              {voice.length > LIMIT && <small>{tx('overviewVoiceMax')}</small>}
              {voice.length > 0 && voice.length <= LIMIT && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => run('voice')}
                >
                  <Mic2 />
                  {tx('overviewVoice', { n: voice.length })}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => run('script')}>
                <FileSearch />
                {tx('runScript')}
              </Button>
              <Button size="sm" onClick={() => run('preview')}>
                <Play />
                {tx('runPreview')}
              </Button>
            </>
          ) : (
            <>
              <small className="cs-overview-hint">{tx('overviewHint')}</small>
              <Button size="sm" onClick={close}>
                {tx('close')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function OverviewButton(props: Props) {
  const { audio, store } = useSession()
  const tx = useText()
  const [open, show] = useState(false)
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={tx('overview')}
        className="cs-overview-trigger"
        onClick={() => {
          store.setState({ playing: false })
          audio.claim()
          show(true)
        }}
      >
        <LayoutGrid />
        <span>{tx('overviewShort')}</span>
      </Button>
      {open && <Overview {...props} close={() => show(false)} />}
    </>
  )
}
