import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  Columns2,
  Footprints,
  Hand,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'
import { newId } from '@/api/creative'
import type { Movement } from '@/api/creative-performance'
import {
  actions,
  stageAPI,
  type ActingScore,
  type FitResult,
  type MovementRequest,
  type MotionMapping,
} from '@/api/creative-stage'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Problem, Tool, useText } from '@/pages/creative/common'
import { useSession } from '@/pages/creative/session'
import {
  MoveTitle,
  StashCandidate,
  useMotionShelf,
} from '@/pages/creative/stage/motion-shelf'
import { defaultScore, toMovement } from '@/pages/creative/stage/motion-ops'
import {
  ContactIcons,
  names,
  PoseStrip,
} from '@/pages/creative/stage/motion-card'
import {
  Parts,
  parts,
  ScoreFields,
  standard,
  type Transfer,
} from '@/pages/creative/stage/motion-options'
import { MotionStudy } from '@/pages/creative/stage/motion-study'
import type { Stage } from '@/pages/creative/stage/use-stage'
import { MotionImport } from '@/pages/creative/stage/motion-import'
import {
  AnchorReport,
  ContactEditor,
} from '@/pages/creative/stage/contact-editor'
import {
  sections,
  type MotionSection,
} from '@/pages/creative/stage/contact-view'
import './motion-library.css'

type Action = ActingScore['action']
type InputData = MovementRequest | MotionMapping
type Item = { preset: ActingScore } | ({ movement: Movement } & Transfer)
export type Rehearse = (title: string, request: InputData) => void

function useRehearsal(s: Stage) {
  const { pid } = useSession()
  const request = useRef<AbortController | null>(null)
  const basis = s.current
  const range = s.selected && s.selected.start + '-' + s.selected.end
  const run = useMutation({
    mutationFn: async ({
      body,
      controller,
    }: {
      body: InputData
      controller: AbortController
    }) => {
      if ('joints' in body) {
        const fit = await stageAPI.retarget(pid, body, controller.signal)
        return { draft: fit.draft, fit }
      }
      return {
        draft: await stageAPI.movement(pid, body, controller.signal),
        fit: undefined as FitResult | undefined,
      }
    },
    retry: false,
    gcTime: 0,
    // The panel says why a movement was refused, in its own words.
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
  const { reset } = run
  useEffect(
    () => () => {
      request.current?.abort()
      reset()
    },
    [basis, s.locked, range, reset],
  )
  const stop = () => {
    request.current?.abort()
    reset()
    if (s.audition) s.preview(null)
  }
  const play: Rehearse = (title, body) => {
    const within = 'window' in body ? body.window : undefined
    if (s.active || s.duo || s.locked || (s.selected && !within)) return
    stop()
    s.pause()
    const controller = new AbortController()
    request.current = controller
    run.mutate(
      { body, controller },
      {
        onSuccess: ({ draft, fit }) => {
          if (!controller.signal.aborted)
            s.auditionMove(title, draft, fit, within)
        },
      },
    )
  }
  return { play, stop, pending: run.isPending, error: run.error }
}

function Refusal({
  reason,
  dismiss,
}: {
  reason: unknown
  dismiss: () => void
}) {
  const place = useRef<HTMLDivElement>(null)
  // The import button sits far below this line, out of sight on a phone.
  useLayoutEffect(() => {
    if (reason)
      place.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
  }, [reason])
  return (
    !!reason && (
      <div ref={place}>
        <Problem reason={reason} dismiss={dismiss} />
      </div>
    )
  )
}

function Review({ s, onExit }: { s: Stage; onExit: () => void }) {
  const tx = useText()
  const a = s.audition
  const panel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const element = panel.current
    if (!element || !a) return
    // The launch button disappears on success. Land once at the decision
    // and let the controls below scroll freely, including keyboard focus.
    const active = document.activeElement
    if (active === document.body || element.parentElement?.contains(active)) {
      element.focus({ preventScroll: true })
    }
    element.scrollIntoView?.({ block: 'start', behavior: 'instant' })
  }, [a])
  if (!a) return null
  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label={tx('pgAudition')}
      className="pg-rehearsal"
    >
      <div className="pg-row">
        <span className="pg-live-dot" />
        <strong className="pg-ellip">
          {tx('pgAudition')} · {a.title}
        </strong>
        <div className="pg-push" />
        <Tool label={tx('pgEndAudition')} onClick={onExit}>
          <X />
        </Tool>
      </div>
      <StashCandidate s={s} />
      <div className="pg-row">
        <Button
          variant={s.compare ? 'secondary' : 'outline'}
          size="sm"
          aria-pressed={s.compare}
          onClick={() => s.pair(s.compare ? false : 'full')}
        >
          <Columns2 />
          {tx('pgCompare')}
        </Button>
        <Button
          size="sm"
          disabled={s.locked}
          onClick={() => {
            if (s.apply(a.draft)) onExit()
          }}
        >
          <Check />
          {tx('pgApply')}
        </Button>
      </div>
    </section>
  )
}

function moveBlock(s: Stage, k: Action) {
  if (s.frames < 36 || s.frames > 144) return 'pgNeedShort'
  if (['collect', 'approach', 'cross'].includes(k)) {
    if (!['left', 'right'].includes(s.current.prop)) return 'pgNeedProp'
  } else if (k !== 'bow' && s.current.contacts?.grasp) return 'pgDropHold'
  return undefined
}

function ProjectShelf({
  s,
  select,
}: {
  s: Stage
  select: (m: Movement) => void
}) {
  const tx = useText()
  const { shelf, persist } = useMotionShelf(s)
  const [query, find] = useState('')
  const [name, open] = useState<{
    id: string
    title: string
    rename: boolean
  }>()
  const filtered = shelf.filter((v) =>
    v.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const valid = !!toMovement(s.current, '_', '0'.repeat(32))
  const change = (id: string, rename: boolean, title: string) => {
    open({ id, rename, title })
    s.pause()
  }
  function keep(title: string) {
    if (!name) return
    const addition = toMovement(s.current, title, name.id)
    const next = name.rename
      ? shelf.map((m) => (m.id === name.id ? { ...m, name: title } : m))
      : addition
        ? [addition, ...shelf]
        : undefined
    if (next && persist(next)) {
      if (!name.rename) s.say('pgKeepDone')
      find('')
      open(undefined)
    }
  }
  return (
    <>
      <div className="pg-row">
        <h4>{tx('pgShelf')}</h4>
        <code>{shelf.length} / 32</code>
        <span className="pg-push" />
        <Tool
          label={tx('pgSaveMove')}
          disabled={s.locked || !valid || shelf.length >= 32}
          onClick={() => change(newId(), false, s.subject.shot.title)}
        >
          <BookmarkPlus />
        </Tool>
      </div>
      {name ? (
        <div className="pg-stack">
          <MoveTitle
            key={name.id}
            initial={name.title}
            rename={name.rename}
            disabled={s.locked}
            save={keep}
            close={() => open(undefined)}
          />
          <p className="pg-help">{tx('pgMoveInfo')}</p>
        </div>
      ) : (
        !shelf.length && (
          <p className="pg-help">{tx(valid ? 'pgMoveInfo' : 'pgNoBody')}</p>
        )
      )}
      {shelf.length > 4 && (
        <Input
          inputSize="sm"
          value={query}
          placeholder={tx('pgMotionFind')}
          aria-label={tx('pgMotionFind')}
          onChange={(e) => find(e.currentTarget.value)}
        />
      )}
      {!!shelf.length && (
        <div className="pg-shelf">
          {filtered.map((move) => (
            <div key={move.id} className="pg-row">
              <button
                type="button"
                title={move.name}
                className="pg-shelf-item"
                disabled={s.locked || !!s.selected || s.frames > 144}
                onClick={() => select(move)}
              >
                <PoseStrip move={move} />
                <span>
                  <strong className="pg-ellip">{move.name}</strong>
                  <span>
                    <code>{tx('pgFrames', { n: move.frames })}</code>
                    <ContactIcons move={move} />
                  </span>
                </span>
              </button>
              <Tool
                label={tx('rename') + ' · ' + move.name}
                disabled={s.locked}
                onClick={() => change(move.id, true, move.name)}
              >
                <Pencil />
              </Tool>
              <Tool
                label={tx('remove') + ' · ' + move.name}
                disabled={s.locked}
                onClick={() => {
                  if (persist(shelf.filter((v) => v.id !== move.id)))
                    open(undefined)
                }}
              >
                <Trash2 />
              </Tool>
            </div>
          ))}
          {!filtered.length && <p className="pg-help">{tx('pgNoneFound')}</p>}
        </div>
      )}
    </>
  )
}

export function MoveLibrary({ s, entry }: { s: Stage; entry?: ReactNode }) {
  const tx = useText()
  const tab = s.anchors.section
  const { play, stop, error, pending } = useRehearsal(s)
  const [item, choose] = useState<Item>()
  function reset() {
    stop()
    choose(undefined)
  }
  function nameOf(v: Item) {
    return 'preset' in v ? tx(names[v.preset.action]) : v.movement.name
  }
  function preview(next: Item) {
    choose(next)
    play(nameOf(next), { ...next, source: s.current })
  }
  const blocks = actions.map((k) => moveBlock(s, k))
  const blocked = !!s.selected || s.locked || pending
  if (s.active || s.duo) return null
  const decision = <Review s={s} onExit={reset} />
  const report = s.audition && <AnchorReport s={s} />
  return (
    <>
      <SegmentedControl<MotionSection>
        size="sm"
        fullWidth
        aria-label={tx('pgMoves')}
        value={tab}
        onValueChange={(v) => {
          reset()
          s.anchors.open(v)
          s.guide('none')
        }}
        options={sections.map((value) => ({ value, label: tx(value) }))}
      />
      {tab !== 'pgMap' && decision}
      {pending && (
        <div className="pg-row">
          <output>{tx('pgAwaitRequest')}</output>
          <Tool label={tx('cancel')} onClick={reset}>
            <X />
          </Tool>
        </div>
      )}
      <Refusal reason={error} dismiss={reset} />
      {tab !== 'pgMap' && report}
      {s.selected && tab === 'pgClips' && (
        <p className="pg-help">{tx('pgNeedWhole')}</p>
      )}
      {tab === 'pgTouches' ? (
        <ContactEditor s={s} />
      ) : tab === 'pgMap' ? (
        <MotionImport
          key={s.id}
          s={s}
          play={play}
          stop={stop}
          blocked={s.locked || pending}
          decision={decision}
          report={report}
        />
      ) : item ? (
        <>
          <div className="pg-row">
            <Tool label={tx('pgClips')} onClick={reset}>
              <ArrowLeft />
            </Tool>
            <h4 className="pg-ellip">{nameOf(item)}</h4>
          </div>
          {'preset' in item ? (
            <ScoreFields
              take={s.current}
              value={item.preset}
              onChange={(preset) => {
                stop()
                choose({ preset })
              }}
            />
          ) : (
            <>
              <div className="pg-row">
                <ContactIcons move={item.movement} />
                <span>
                  {tx('pgImportedFrames', {
                    from: item.movement.frames,
                    to: s.frames,
                  })}
                </span>
              </div>
              <Parts
                items={parts}
                canAlign={[
                  item.movement.tracks,
                  ...(item.movement.pickups ?? []).map((p) => p.tracks),
                ].some((t) => t.shift || t.depth)}
                value={item}
                onChange={(opts) => {
                  stop()
                  choose({ movement: item.movement, ...opts })
                }}
              />
            </>
          )}
          {!s.audition && !pending && (
            <Button size="sm" disabled={blocked} onClick={() => preview(item)}>
              {tx('pgAuditionAgain')}
            </Button>
          )}
          {!pending && !error && (
            <p className="pg-help">
              {tx(s.audition ? 'pgPreviewFirst' : 'pgPreviewModified')}
            </p>
          )}
        </>
      ) : (
        <>
          <MotionStudy onAdded={() => s.say('pgStudyAdded')} />
          {!s.review && entry}
          <ProjectShelf
            s={s}
            select={(movement) => preview({ movement, ...standard })}
          />
          <h4>{tx('pgProfile')}</h4>
          <div className="pg-moves">
            {actions.map((key, i) => (
              <button
                type="button"
                key={key}
                aria-label={tx(names[key])}
                title={blocks[i] ? tx(blocks[i]) : tx('pgAudition')}
                disabled={blocked || !!blocks[i]}
                onClick={() => preview({ preset: defaultScore(key) })}
              >
                <PoseStrip move={key} />
                <span>
                  {tx(names[key])}
                  {['walk', 'cross', 'approach'].includes(key) ? (
                    <Footprints />
                  ) : key === 'collect' ? (
                    <Hand />
                  ) : null}
                </span>
              </button>
            ))}
          </div>
          {blocks.find(Boolean) && (
            <p className="pg-help">{tx(blocks.find(Boolean)!)}</p>
          )}
        </>
      )}
    </>
  )
}
