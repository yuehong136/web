import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ArrowLeft,
  Brush,
  Blocks,
  Camera,
  Clapperboard,
  Frame,
  History,
  Layers,
  LoaderCircle,
  Lock,
  Maximize,
  Minimize,
  PanelsTopLeft,
  Video,
} from 'lucide-react'
import { type Shoot, type ShootModel, shooting } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Problem, Tool, useText } from './common'
import {
  activeRegion,
  forAction,
  numberTag,
  subjects,
  submission,
  type Operation,
  type Subject,
} from './direction'
import { useSession, useDesk } from './session'
import { createShoot, TakeSession, useTake, useSetup } from './shoot-store'
import { operationLabel, TakeApproval } from './take-approval'
import { TakeViewer, TakeReview } from './take-viewer'
import { TakeComposer } from './take-composer'
import { TakeResults } from './take-results'
import { edgeKeys, useRehearsal } from './take-strip'
import { useCatalog, useShootActions, type useShoots } from './use-shoots'
import { incomingChoice } from './skill-transfer'
import { useWritingSkill } from './use-skills'
import { aimAt } from './take-window'
import { FPS } from './timeline'
import './take-workspace.css'
import './take-strip.css'
import './take-results.css'

type Feed = ReturnType<typeof useShoots>
const SkillDesk = lazy(() =>
  import('./skill-desk').then((m) => ({ default: m.SkillDesk })),
)
const icons = {
  layout: PanelsTopLeft,
  edit: Brush,
  camera: Camera,
  motion: Video,
}

function useKeys(
  draft: ReturnType<typeof useTake>,
  leave: () => void,
  busy: boolean,
  crafting: boolean,
) {
  const press = useEffectEvent((e: KeyboardEvent) => {
    const element = e.target
    if (
      busy ||
      e.isComposing ||
      e.defaultPrevented ||
      e.altKey ||
      !(element instanceof Element) ||
      element.closest(
        'input,textarea,select,[contenteditable=true],[role=combobox],[role=listbox],[role=menu],[role=slider]',
      ) ||
      document.querySelector(
        '[role=dialog],[role=alertdialog],dialog[open],[role=listbox],[data-popup-open]',
      )
    )
      return
    const s = draft.getState()
    const { frame } = s.range
    const key = e.key.toLowerCase()
    if (e.metaKey || e.ctrlKey) {
      if (
        key === 'z' &&
        !crafting &&
        activeRegion(s) &&
        !s.history &&
        !s.source.locked
      ) {
        e.preventDefault()
        s.undoInk(e.shiftKey)
      }
      return
    }
    if (key === 'escape') {
      e.preventDefault()
      if (s.preview) draft.setState({ preview: null })
      else if (s.history) draft.setState({ history: false })
      else leave()
      return
    }
    if (s.history || !s.source.clip) return
    if (
      key === ' ' &&
      !element.closest('button,[role=radio],video,[role=application]')
    ) {
      if (!e.repeat) draft.setState({ playing: !s.playing })
    } else if (key === 'arrowleft' || key === 'arrowright') {
      if (element.closest('[role=radio],[role=application]')) return
      s.seek(frame + (key === 'arrowleft' ? -1 : 1) * (e.shiftKey ? FPS : 1))
    } else if (key === edgeKeys.start.toLowerCase()) s.edge('start', frame)
    else if (key === edgeKeys.end.toLowerCase()) s.edge('end', frame + 1)
    else if (!crafting && key === 'k' && s.operation === 'camera')
      s.aim(aimAt(s.keys, frame))
    else return
    e.preventDefault()
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => press(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

function moveTo(store: ReturnType<typeof useSession>['store'], next: Subject) {
  const id = next.id
  store.setState(
    next.clip
      ? {
          focus: id,
          frame: next.start,
          view: store.getState().view === 'scenes' ? 'scenes' : 'cut',
          loop: null,
        }
      : { layer: id, view: 'board', loop: null },
  )
}
function Menu({
  items,
  models,
  disabled,
  toggle,
  wide,
  focus,
}: {
  items: Subject[]
  models: ShootModel[]
  disabled: boolean
  toggle: () => void
  wide: boolean
  focus: boolean
}) {
  const { store, caps } = useSession()
  const crafting = useDesk((s) => !!s.crafting) && caps.skills
  const tx = useText(),
    draft = useTake()
  const source = useSetup((s) => s.source)
  const operation = useSetup((s) => s.operation)
  const history = useSetup((s) => s.history)
  const actions: (Operation | 'skills')[] = []
  if (source.asset && forAction('edit', models).length) actions.push('edit')
  if (source.clip) {
    if (source.size[0] !== source.size[1] && forAction('motion', models).length)
      actions.push('motion')
    actions.push('camera')
  } else actions.push('layout')
  if (caps.skills) actions.push('skills')
  const choices = useMemo(
    () =>
      items.map((item) => ({
        label: numberTag(item.number) + ' · ' + item.name,
        value: item.id,
        description:
          tx(item.layer ? 'board' : 'clip') +
          (item.locked ? ' · ' + tx('locked') : ''),
        icon: item.layer ? <Layers /> : <Clapperboard />,
      })),
    [items, tx],
  )
  const select = (id: string) => {
    const next = items.find((i) => i.id === id)
    if (!next || source.id === id) return
    draft.setState({ playing: false })
    moveTo(store, next)
  }
  return (
    <>
      <div className="cs-direct-source">
        <SelectWithSearch
          ariaLabel={tx('takeTarget')}
          options={choices}
          value={source.id}
          onChange={select}
          disabled={disabled}
          variant="minimal"
          searchPlaceholder={tx('takeTarget')}
        />
        {source.locked && <Lock aria-label={tx('locked')} />}
      </div>
      {!focus && (
        <SegmentedControl<Operation | 'skills'>
          size="sm"
          aria-label={tx('takeMethod')}
          value={crafting ? 'skills' : operation}
          disabled={disabled}
          options={actions.map((value) => {
            if (value === 'skills')
              return { value, label: tx('skSkills'), icon: <Blocks /> }
            const Icon = icons[value]
            return { value, label: tx(operationLabel[value]), icon: <Icon /> }
          })}
          onValueChange={(value) => {
            store.setState({ crafting: value === 'skills' })
            draft.setState({
              operation: value === 'skills' ? operation : value,
              playing: false,
              history: false,
              preview: null,
            })
          }}
        />
      )}
      <div className="cs-row cs-direct-actions">
        <Tool
          label={tx(focus ? 'exitFocus' : 'focus')}
          disabled={disabled}
          onClick={toggle}
        >
          {focus ? <Minimize /> : <Maximize />}
        </Tool>
        {!focus && (
          <Button
            size="sm"
            variant={history ? 'secondary' : 'outline'}
            aria-pressed={history}
            disabled={disabled}
            onClick={() =>
              draft.setState({
                preview: null,
                history: !history,
                playing: false,
              })
            }
            aria-label={tx('takeDrafts')}
            title={tx(history ? 'takeReturn' : 'takeDrafts')}
          >
            <History />
            {wide && tx('takeDrafts')}
          </Button>
        )}
      </div>
    </>
  )
}

function Playback() {
  useRehearsal()
  return null
}

function Room({
  jump,
  items,
  models,
  feed,
  leave,
  wide,
}: {
  jump: (next: Subject, id: string) => void
  items: Subject[]
  models: ShootModel[]
  feed: Feed
  leave: () => void
  wide: boolean
}) {
  const tx = useText(),
    draft = useTake()
  const { data, store, caps } = useSession()
  const crafting = useDesk((s) => !!s.crafting) && !!caps.skills
  const actions = useShootActions()
  const writingSkill = useWritingSkill()
  const switchingBlocked = actions.busy || writingSkill
  const selected = useSetup((s) => s.preview)
  const history = useSetup((s) => s.history)
  const source = useSetup((s) => s.source)
  const rows: Shoot[] = feed.data?.items ?? []
  const review = selected && rows.find((r) => r.id === selected.id)
  const [focus, enlarge] = useState(false)
  const root = useRef<HTMLElement>(null)
  // Keep the pre-render plate out of the live shot store. No prompts, hand edits or dispatch target move to it.
  const plate = useSetup((s) => s.skillEdit?.recovered?.plate)
  const replay = useMemo(() => plate && createShoot(plate, 0, []), [plate])
  const transport = crafting && !history && replay ? replay : draft
  useLayoutEffect(
    () => () => {
      transport.setState({ playing: false })
    },
    [transport],
  )
  function close() {
    transport.setState({ playing: false })
    leave()
  }
  useKeys(
    transport,
    () => (focus ? enlarge(false) : close()),
    switchingBlocked || !!actions.intent,
    crafting,
  )
  useLayoutEffect(() => {
    if (store.getState().crafting)
      draft.setState({ history: false, preview: null })
    root.current?.focus({ preventScroll: true })
    return () => {
      draft.setState({ playing: false })
    }
  }, [draft, store])
  const active = rows.find(shooting)
  const playback = useDesk((s) => s.failure)
  return (
    <section
      className="cs-direct"
      ref={root}
      tabIndex={-1}
      aria-label={tx('direct')}
      data-focus={focus}
    >
      <TakeSession store={transport}>
        <Playback />
      </TakeSession>
      <header className="cs-direct-header">
        <Button
          aria-label={tx('returnCut')}
          variant="ghost"
          size="sm"
          onClick={close}
          disabled={switchingBlocked}
        >
          <ArrowLeft />
          {wide && tx('direct')}
        </Button>
        <Menu
          items={items}
          models={models}
          disabled={switchingBlocked}
          wide={wide}
          focus={focus}
          toggle={() => enlarge(!focus)}
        />
      </header>
      <Problem
        reason={playback}
        dismiss={() => store.setState({ failure: null })}
      />
      {crafting && !history ? (
        <Suspense
          fallback={<output className="m-auto">{tx('loading')}</output>}
        >
          <TakeSession store={transport}>
            <SkillDesk
              original={draft}
              models={models}
              actions={actions}
              active={!!active}
              focus={focus}
              items={items}
              jump={jump}
            />
          </TakeSession>
        </Suspense>
      ) : (
        <div className="cs-direct-body" data-review={!!review}>
          <div className="cs-direct-view">
            {review && selected ? (
              <TakeReview
                key={review.id}
                r={review}
                index={selected.index}
                models={models}
                reveal={() => enlarge(false)}
              />
            ) : (
              <TakeViewer
                busy={!!active || actions.busy}
                grab={() => {
                  const s = draft.getState()
                  actions.quote(
                    submission(s, source, data.revision, models, 'en', 'frame'),
                  )
                }}
              />
            )}
          </div>
          <aside
            hidden={focus}
            className="cs-direct-panel"
            aria-label={tx(history ? 'takeDrafts' : 'takeDirection')}
          >
            {history ? (
              <TakeResults
                items={rows}
                actions={actions}
                refresh={() => void feed.refetch()}
                error={feed.error}
              />
            ) : (
              <>
                {!!active && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      draft.setState({ history: true, playing: false })
                    }
                  >
                    <LoaderCircle className="animate-spin" />
                    {tx('takeFollow')}
                  </Button>
                )}
                <TakeComposer
                  actions={actions}
                  models={models}
                  busy={!!active || actions.busy}
                />
              </>
            )}
          </aside>
        </div>
      )}
      {actions.intent && (
        <TakeApproval
          intent={actions.intent}
          key={actions.intent.offer.id}
          actions={actions}
        />
      )}
    </section>
  )
}

function Drafts({
  source,
  models,
  ...props
}: {
  source: Subject
  models: ShootModel[]
  items: Subject[]
  feed: Feed
  leave: () => void
  wide: boolean
}) {
  const { store, start, data } = useSession()
  const frame = useDesk((s) => s.frame)
  // A session belongs to one saved revision and is held only while that
  // project stays open. Switching shots never moves prompts between targets.
  const [sessions, keep] = useState(() => {
    const initial = createShoot(source, frame, models)
    const skillChoice = incomingChoice(
      start?.transfer,
      data.revision.id,
      source,
    )
    if (skillChoice) initial.setState({ skillChoice })
    return new Map([[source.id, initial]])
  })
  const local = sessions.get(source.id)
  if (!local) {
    keep(new Map(sessions).set(source.id, createShoot(source, frame, models)))
    return null
  }
  function jump(next: Subject, id: string) {
    const target =
      sessions.get(next.id) ?? createShoot(next, next.start, models)
    target.setState({
      skillChoice: id,
      history: false,
      preview: null,
      playing: false,
    })
    if (!sessions.has(next.id)) keep(new Map(sessions).set(next.id, target))
    moveTo(store, next)
  }
  return (
    <TakeSession store={local}>
      <Room key={source.id} models={models} jump={jump} {...props} />
    </TakeSession>
  )
}

export function TakeWorkspace({
  feed,
  wide,
  leave,
}: {
  feed: Feed
  wide: boolean
  leave: () => void
}) {
  const tx = useText()
  const catalog = useCatalog()
  const { data, library, caps } = useSession()
  const board = useDesk((s) => s.view === 'board')
  const id = useDesk((s) => (s.view === 'board' ? s.layer : s.focus))
  const items = useMemo(
    () => subjects(data.revision, caps, library),
    [data.revision, caps, library],
  )
  const source =
    items.find((i) => i.id === id) ??
    items.find((i) => !!i.layer === board && !i.locked) ??
    items[0]
  if (catalog.isPending)
    return <output className="m-auto">{tx('loading')}</output>
  if (!source || !catalog.data)
    return (
      <div className="cs-form m-auto">
        <Frame />
        <p>{tx('takeNoSource')}</p>
        <Problem reason={catalog.error}>
          <Button variant="outline" onClick={() => void catalog.refetch()}>
            {tx('retry')}
          </Button>
        </Problem>
        <Button variant="outline" onClick={leave}>
          <ArrowLeft />
          {tx('returnCut')}
        </Button>
      </div>
    )
  return (
    <Drafts
      items={items}
      models={catalog.data}
      source={source}
      feed={feed}
      leave={leave}
      wide={wide}
    />
  )
}
