import { useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  Blocks,
  Aperture,
  ArrowRight,
  Check,
  CircleDashed,
  Clock3,
  CopyPlus,
  Layers,
  Film,
  RotateCw,
  Square,
  X,
} from 'lucide-react'
import { shooting, type Shoot, type ShootItem } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import { operationLabel, RateSource } from './take-approval'
import { useSession } from './session'
import { useTake, useSetup } from './shoot-store'
import { TakeInspection } from './take-inspection'
import { dateTime, Tool, useText, Problem } from './common'
import { Poster, useVisible } from './media'
import { auditionDesign, auditionRange } from './take-window'
import { letter } from './direction'
import { RecentUsage, Usage } from './take-usage'
import { tc } from './take-strip'
import { makeEdition, pack, recordMove, toolLabels } from './skill-model'
import { SkillOrigin } from './skill-origin'
import type { ShootActions } from './use-shoots'

function Ideas({ ideas }: { ideas: NonNullable<ShootItem['ideas']> }) {
  const tx = useText(),
    draft = useTake()
  const { store } = useSession()
  const count = useSetup((s) => s.samples.length)
  const operation = useSetup((s) => s.operation)
  const locked = useSetup((s) => s.source.locked)
  const canCopy = !locked && (operation === 'edit' || operation === 'motion')
  const select = (instructions: string[], add = false) => {
    const { samples, sample } = draft.getState()
    const next = instructions.map((prompt) => ({ ...samples[sample], prompt }))
    const applied = [...samples]
    const index = add ? samples.length : sample
    applied.splice(index, add ? 0 : 1, ...next)
    if (applied.length > 4) return
    store.setState({ crafting: false })
    draft.setState({
      samples: applied,
      sample: index,
      suggestionUndo: { prior: samples, applied, index: sample },
      history: false,
      playing: false,
      preview: null,
    })
  }
  return (
    <div className="cs-direct-ideas">
      {canCopy && operation === 'edit' && count === 1 && ideas.length > 1 && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => select(ideas.map((idea) => idea.instruction))}
        >
          <Layers />
          {tx('takeApplyIdeas', { last: letter(ideas.length - 1) })}
        </Button>
      )}
      {ideas.map(({ label, instruction }, index) => (
        <div key={index}>
          <strong>{label}</strong>
          <p>{instruction}</p>
          {canCopy && (
            <div className="cs-row">
              <Button
                variant="outline"
                size="sm"
                onClick={() => select([instruction])}
              >
                {tx('takeUseIdea')}
              </Button>
              {operation === 'edit' && (
                <Tool
                  disabled={count >= 4}
                  label={tx('takeAddIdea')}
                  onClick={() => select([instruction], true)}
                >
                  <CopyPlus />
                </Tool>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function Tile({
  r,
  item,
  index,
}: {
  r: Shoot
  item: ShootItem
  index: number
}) {
  const tx = useText(),
    space = useSession(),
    draft = useTake()
  const asset = space.library.get(item.asset_id ?? '')
  const selected = useSetup(
    (s) => s.preview?.id === r.id && s.preview.index === index,
  )
  const { ref, visible } = useVisible<HTMLButtonElement>()
  if (!asset)
    return (
      <span className="cs-missing-take">
        {item.state === 'complete' ? <Check /> : <CircleDashed />}
        {tx(item.state)}
      </span>
    )
  return (
    <button
      type="button"
      ref={ref}
      aria-pressed={selected}
      className="cs-result-poster"
      aria-label={tx('takeCompare', { letter: letter(index) })}
      onClick={() =>
        draft.setState({ preview: { id: r.id, index }, playing: false })
      }
    >
      <span className="cs-result-art">
        {visible && <Poster space={space} asset={asset} />}
      </span>
      <span className="cs-result-label">
        {asset.kind === 'video' && <Film />}
        {letter(index)}
      </span>
    </button>
  )
}

function RecordRow({ r, actions }: { r: Shoot; actions: ShootActions }) {
  const tx = useText(),
    draft = useTake()
  const session = useSession()
  const { scope, state } = r
  const error = r.items.find((i) => i.error)?.error
  const { direction: d, track, action } = scope
  const ideas = r.items[0].ideas
  const editing = useSetup((s) => s.skillEdit)
  const move = r.items[0].move
  const reusable =
    session.caps.skills && (move || (action === 'camera' && d.keys.length >= 2))
  const active = shooting(r)
  const stale = d.revision_id !== session.data.revision.id
  const preview = useSetup((s) => (s.preview?.id === r.id ? s.preview : null))
  const [more, expand] = useState(false)
  const canStop =
    active && !r.stopping && r.items.some((i) => i.state === 'waiting')
  const first = r.items.findIndex((i) => i.asset_id)
  const clip = session.data.revision.document.clips.find(
    (c) => c.id === d.target_id,
  )
  const subject =
    !stale &&
    clip &&
    session.data.revision.document.shots.find((s) => s.id === clip.shot_id)
  const info = [scope.model, scope.instance].filter(Boolean).join(' · ')
  return (
    <article className="cs-take-receipt" data-selected={!!preview}>
      <header className="cs-line">
        <strong>
          {tx(
            scope.skill ? toolLabels[scope.skill.tool] : operationLabel[action],
          )}{' '}
          · {tx('vLabel', { n: scope.number })}
        </strong>
        <output data-live={active}>
          {active && <Clock3 />}
          {tx(state)}
        </output>
      </header>
      <small title={info}>
        {track === 'board'
          ? tx('board')
          : tc(scope.start) + ' – ' + tc(scope.start + d.end - d.start - 1)}
        {subject && ' · ' + subject.title}
      </small>
      {scope.skill && <SkillOrigin stamp={scope.skill} busy={actions.busy} />}
      {move && <strong>{move.label}</strong>}
      {ideas ? (
        <Ideas ideas={ideas} />
      ) : move ? null : (
        <div className="cs-take-results">
          {r.items.map((item, i) => (
            <Tile key={i} r={r} item={item} index={i} />
          ))}
        </div>
      )}
      {reusable && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const seed = pack(
              move?.label ?? scope.skill?.title ?? tx('skCamera'),
              move?.recipe ?? recordMove(d.keys),
            )
            draft.setState({
              skillEdit: editing ?? {
                ...makeEdition(seed),
                proposal: move?.recipe,
              },
              skillTrace: undefined,
              history: false,
              preview: null,
              playing: false,
            })
            session.store.setState({ crafting: true })
          }}
        >
          {move ? <Aperture /> : <Blocks />}
          {tx(editing ? 'skUnsaved' : move ? 'skOpenMove' : 'skSaveAs')}
        </Button>
      )}
      {error && <Problem reason={error} />}
      {state === 'recoverable' && (
        <>
          <small>{tx('takeRecover')}</small>
          <Button
            variant="outline"
            size="sm"
            disabled={actions.busy}
            onClick={() => actions.change(r.id, 'collect')}
          >
            <RotateCw />
            {tx('takeCollect')}
          </Button>
        </>
      )}
      {canStop && (
        <Button
          size="sm"
          variant="outline"
          disabled={actions.busy}
          onClick={() => actions.change(r.id, 'stop')}
        >
          <Square />
          {tx('takeStop')}
        </Button>
      )}
      {active && r.stopping && <small>{tx('takeStopping')}</small>}
      {(stale || action === 'frame') && first !== -1 && (
        <small>{tx(stale ? 'takeObsolete' : 'takeFrameStored')}</small>
      )}
      {first !== -1 && !preview && (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            draft.setState({
              preview: { id: r.id, index: first },
              playing: false,
            })
          }
        >
          {tx('takeLook')}
          <ArrowRight />
        </Button>
      )}
      <Usage r={r} expanded={more} />
      <button
        type="button"
        className="cs-take-when"
        aria-expanded={more}
        onClick={() => expand(!more)}
      >
        <span>{dateTime(r.created_at)}</span>
        <span>{info || tx(first >= 0 ? 'takeStored' : 'takeLocal')}</span>
      </button>
      {more && (
        <small>
          {info && info + ' · '}
          {scope.size.join(' × ')}
          {scope.cost.source && (
            <>
              {' '}
              · <RateSource value={scope.cost.source} />
            </>
          )}{' '}
          · {r.id.slice(0, 8)}
        </small>
      )}
    </article>
  )
}

export function TakeResults({
  items,
  actions,
  refresh,
  error,
}: {
  items: Shoot[]
  actions: ShootActions
  refresh: () => void
  error: unknown
}) {
  const tx = useText(),
    draft = useTake()
  return (
    <>
      <header className="cs-line cs-results-head">
        <Tool
          label={tx('takeReturn')}
          onClick={() =>
            draft.setState({ history: false, preview: null, playing: false })
          }
        >
          <ArrowLeft />
        </Tool>
        <strong>{tx('takeDrafts')}</strong>
        <RecentUsage items={items} />
        <Tool label={tx('checkActivity')} onClick={refresh}>
          <RotateCw />
        </Tool>
      </header>
      <div className="cs-take-feed">
        <Problem
          reason={error ?? actions.error}
          dismiss={!error ? actions.close : undefined}
        />
        {!items.length && (
          <div className="cs-form">
            <strong>{tx('takeEmpty')}</strong>
            <p className="cs-muted">{tx('takeEmptyHint')}</p>
          </div>
        )}
        {items.map((r) => (
          <RecordRow key={r.id} r={r} actions={actions} />
        ))}
        {items.length >= 32 && <small>{tx('takeRecent')}</small>}
      </div>
    </>
  )
}

export function TakeChoice({
  r,
  index,
  children,
}: {
  r: Shoot
  index: number
  children: ReactNode
}) {
  const tx = useText(),
    draft = useTake()
  const { data, library, store } = useSession()
  const { direction: d, action, track } = r.scope
  const asset = library.get(r.items[index].asset_id ?? '')
  const stale = data.revision.id !== d.revision_id
  const tryTake = () => {
    if (!asset || stale || store.getState().base.id !== d.revision_id) return
    const variant = d.variants[index]
    const board = track === 'board'
    store.getState().audition(board ? 'layer' : 'swap', (doc) =>
      board
        ? auditionDesign(doc, library, d, {
            ...variant,
            picture_id: action === 'edit' ? asset.id : variant.picture_id,
          })
        : auditionRange(doc, library, d, asset),
    )
  }
  return (
    <div className="cs-choice-bar">
      <Tool
        label={tx('close')}
        onClick={() => draft.setState({ preview: null })}
      >
        <X />
      </Tool>
      <div className="cs-take-picked">
        <strong>{tx('takeSample', { letter: letter(index) })}</strong>
        {stale ? (
          <small title={tx('takeObsolete')}>{tx('takeEarlier')}</small>
        ) : (
          action === 'frame' && <small>{tx('takeFrameStored')}</small>
        )}
      </div>
      <TakeInspection
        r={r}
        index={index}
        name={tx('takeSample', { letter: letter(index) })}
      />
      <div className="cs-take-next">
        {children}
        {asset && !stale && action !== 'frame' && (
          <Button size="sm" onClick={tryTake}>
            {tx(track === 'board' ? 'takeInDesign' : 'takeInCut')}
            <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  )
}
