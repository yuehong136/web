import {
  Activity,
  lazy,
  Suspense,
  useRef,
  useState,
  useLayoutEffect,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { switchStage } from './stage/address'
import { X, Images } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useFiles } from './actions'
import { useShoots } from './use-shoots'
import { shooting } from '@/api/creative-shoots'
import { isDirty } from './desk'
import { mediaAccept, Problem, Tool, useText } from './common'
import { Deliver } from './delivery'
import { Filmstrip } from './filmstrip'
import { Inspector } from './inspector'
import { LayersPanel } from './layers'
import { Monitor, Source } from './monitor'
import { Planner } from './planner'
import { Arrange } from './proposal'
import { useDesk, useSession } from './session'
import { Shelf } from './shelf'
import { Storyboard } from './storyboard'
import { LeaveGuard, SaveVersion, TrialBar, Versions } from './versions'
import { TeamNotice, TeamPanel } from './team-panel'
import { Header, Rail } from './workspace-controls'
import './workspace.css'
import './panels.css'

const PerformanceStage = lazy(() =>
  import('./stage/performance-stage').then((m) => ({
    default: m.PerformanceStage,
  })),
)
const ProjectAgent = lazy(() =>
  import('./director-workspace').then((m) => ({
    default: m.DirectorWorkspace,
  })),
)
type StudioTool = 'manual' | 'skill' | 'project' | 'capture'
const Screenings = lazy(() =>
  import('./screening-desk').then((m) => ({ default: m.ProjectScreenings })),
)
const Scenes = lazy(() =>
  import('./scene-studio').then((m) => ({ default: m.SceneStudio })),
)
const Direct = lazy(() =>
  import('./take-workspace').then((m) => ({ default: m.TakeWorkspace })),
)
const Generate = lazy(() =>
  import('./generate').then((m) => ({ default: m.Generate })),
)
const Gallery = lazy(() =>
  import('./gallery').then((m) => ({ default: m.Gallery })),
)
const Board = lazy(() => import('./board').then((m) => ({ default: m.Board })))
function Retain({ show, children }: { show: boolean; children: ReactNode }) {
  const [mounted, keep] = useState(show)
  if (show && !mounted) keep(true)
  if (!mounted) return null
  return <Activity mode={show ? 'visible' : 'hidden'}>{children}</Activity>
}
function Right({
  save,
  active,
  capture,
}: {
  save: () => void
  active: boolean
  capture?: () => void
}) {
  const { store, library } = useSession()
  const tx = useText()
  const right = useDesk((s) => s.right)
  const source = library.get(useDesk((s) => s.source))
  const name = active ? right : null
  const drawer = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (drawer.current) drawer.current.scrollTop = 0
  }, [name])
  return (
    <aside className="cs-right" hidden={!name}>
      <header className="cs-line">
        <h2>{name && tx(name)}</h2>
        <Tool
          label={tx('close')}
          onClick={() => store.getState().inspect(null)}
        >
          <X />
        </Tool>
      </header>
      <div className="cs-drawer" ref={drawer}>
        <Retain show={name === 'agent'}>
          <Planner save={save} />
        </Retain>
        <Retain show={name === 'recipe'}>
          <Arrange />
        </Retain>
        <Suspense fallback={<output>{tx('loading')}</output>}>
          <Retain show={name === 'generate'}>
            <Generate />
          </Retain>
          {name === 'gallery' && <Gallery />}
        </Suspense>
        {name === 'history' && <Versions />}
        {name === 'export' && <Deliver save={save} />}
        {name === 'properties' && <Inspector capture={capture} />}
        {name === 'layers' && <LayersPanel />}
        {name === 'source' && source && (
          <Source key={source.id} asset={source} />
        )}
      </div>
    </aside>
  )
}
function useWidth() {
  const root = useRef<HTMLDivElement>(null)
  const [width, set] = useState(1200)
  useLayoutEffect(() => {
    const panel = root.current
    if (!panel) return
    const observer = new ResizeObserver((entries) =>
      set(entries[0].contentRect.width),
    )
    observer.observe(panel)
    set(panel.getBoundingClientRect().width)
    return () => observer.disconnect()
  }, [])
  return { root, compact: width < 990, small: width < 775, tight: width < 1200 }
}

export function Workspace({
  initialMission,
}: { initialMission?: string } = {}) {
  const { store, caps, data, sharedBranch, team, start } = useSession()
  const [entry] = useState(() => ({
    mission: initialMission,
    revision: data.revision.id,
  }))
  useLayoutEffect(() => {
    if (entry.mission && caps.director && caps.media && !sharedBranch)
      store.setState({ orchestrating: true, playing: false })
  }, [entry, caps.director, caps.media, sharedBranch, store])
  const [people, manage] = useState(false)
  const feed = useShoots()
  const savedForTake = useRef<StudioTool | null>(null)
  const launcher = useRef(
    start?.transfer ? '.cs-launch-skills' : '.cs-launch-take',
  )
  const reviewing = useDesk((s) => !!s.reviewing)
  const orchestrating = useDesk((s) => s.orchestrating && !s.trial)
  const directing = useDesk((s) => s.directing && !s.trial)
  const tx = useText()
  const [saving, showSave] = useState(false)
  const [focus, focusMode] = useState(false)
  const { root, compact, small, tight } = useWidth()
  const input = useRef<HTMLInputElement>(null)
  const files = useFiles()
  const trial = useDesk((s) => s.trial)
  const left = useDesk((s) => s.left)
  const right = useDesk((s) => s.right)
  const mobile = useDesk((s) => s.mobile)
  const view = useDesk((s) => s.view)
  const reason = useDesk((s) => s.failure)
  const save = () => {
    store.setState({ playing: false })
    if (sharedBranch && !team.proof()) {
      manage(true)
      return
    }
    showSave(true)
  }
  const scenes = view === 'scenes' && !!(caps.production || sharedBranch)
  const showLeft = left && !focus && !trial && (!compact || mobile === 'left')
  const showRight =
    !!right &&
    !focus &&
    !trial &&
    (right !== 'source' || view !== 'cut') &&
    (!compact || mobile === 'right' || right === 'source')
  const overlay = scenes ? showRight : compact && (showLeft || showRight)
  const close = () =>
    showLeft && !scenes
      ? store.setState({ mobile: null })
      : store.getState().inspect(null)
  const openTake = (target: StudioTool) => {
    launcher.current =
      target === 'project'
        ? '.cs-launch-agent'
        : target === 'skill' || target === 'capture'
          ? '.cs-launch-skills'
          : '.cs-launch-take'
    store.setState({
      directing: target !== 'project',
      orchestrating: target === 'project',
      crafting: target === 'skill' || target === 'capture',
      captureFrom: target === 'capture' ? store.getState().focus : undefined,
      playing: false,
      mobile: null,
      failure: null,
    })
  }
  const begin = (target: StudioTool) => {
    if (isDirty(store.getState())) {
      savedForTake.current = target
      save()
    } else openTake(target)
  }
  const direct = caps.shoots && caps.media ? () => begin('manual') : undefined
  const closeTake = () => {
    store.setState({
      directing: false,
      captureFrom: undefined,
      orchestrating: false,
      playing: false,
      failure: null,
    })
    requestAnimationFrame(() =>
      root.current?.querySelector<HTMLButtonElement>(launcher.current)?.focus(),
    )
  }
  const closeSave = () => {
    showSave(false)
    if (savedForTake.current && !isDirty(store.getState()))
      openTake(savedForTake.current)
    savedForTake.current = null
  }
  const navigate = useNavigate()
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const stageAllowed =
    !!caps.performance &&
    !sharedBranch &&
    !params.has('render') &&
    !params.has('mission') &&
    !start?.transfer
  const performing =
    stageAllowed &&
    params.get('stage') === '3d' &&
    !trial &&
    !reviewing &&
    !directing &&
    !orchestrating
  const viewStage = (open: boolean, board = false) => {
    store.getState().setView(board ? 'board' : 'cut')
    store.getState().inspect(board ? 'layers' : null)
    void navigate(
      {
        pathname: location.pathname,
        search: switchStage(location.search, open),
        hash: location.hash,
      },
      { replace: true, state: location.state, preventScrollReset: true },
    )
    if (!open)
      requestAnimationFrame(() =>
        root.current
          ?.querySelector<HTMLButtonElement>(
            board
              ? compact
                ? '.cs-board-dock button:not(:disabled)'
                : '.cs-layer-name[aria-pressed="true"]'
              : '.cs-launch-stage',
          )
          ?.focus(),
      )
  }
  const layout = {
    stage: stageAllowed ? () => viewStage(true) : undefined,
    people: () => {
      store.setState({ playing: false })
      manage(true)
    },
    compact,
    small,
    tight,
    focus,
    focusMode,
    save,
    direct,
    agent:
      caps.director && caps.media && !sharedBranch
        ? () => begin('project')
        : undefined,
    skills:
      caps.shoots && caps.media && caps.skills
        ? () => begin('skill')
        : undefined,
    screen: caps.collaboration
      ? () => {
          store.setState({
            reviewing: {},
            playing: false,
            mobile: null,
            failure: null,
          })
        }
      : undefined,
    shooting: feed.data?.items.some(shooting),
  }
  return (
    <div
      className="cs-workspace"
      ref={root}
      data-compact={compact}
      data-small={small}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          // File drags from a portalled dialog also bubble through React.
          if (
            !performing &&
            !trial &&
            !directing &&
            !reviewing &&
            !orchestrating
          )
            files.setOver(e.currentTarget.contains(e.target as Node))
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          files.setOver(false)
      }}
      onDrop={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          files.setOver(false)
          if (
            !performing &&
            !trial &&
            !directing &&
            !orchestrating &&
            !reviewing &&
            e.currentTarget.contains(e.target as Node)
          )
            files.add(e.dataTransfer.files)
        }
      }}
    >
      <LeaveGuard />
      <Input
        type="file"
        className="hidden"
        ref={input}
        hidden
        multiple
        accept={mediaAccept}
        onChange={(e) => {
          files.add(e.target.files)
          e.target.value = ''
        }}
      />
      <Suspense fallback={<output className="m-auto">{tx('loading')}</output>}>
        <Retain show={orchestrating}>
          <ProjectAgent
            key={data.revision.id}
            initialMission={
              entry.revision === data.revision.id ? entry.mission : undefined
            }
            leave={closeTake}
            arrange={
              caps.planner
                ? () => {
                    closeTake()
                    store.getState().inspect('agent', true)
                  }
                : undefined
            }
          />
        </Retain>
        <Retain show={directing}>
          <Direct
            key={data.revision.id}
            feed={feed}
            wide={!small}
            leave={closeTake}
          />
        </Retain>
      </Suspense>
      {reviewing && (
        <Suspense
          fallback={<output className="m-auto">{tx('rvWaiting')}</output>}
        >
          <Screenings
            save={save}
            leave={() => {
              store.setState({
                reviewing: null,
                playing: false,
                reviewDraft: false,
              })
              requestAnimationFrame(() =>
                root.current
                  ?.querySelector<HTMLButtonElement>('.cs-open-screen')
                  ?.focus(),
              )
            }}
          />
        </Suspense>
      )}
      {performing && (
        <Suspense
          fallback={<output className="m-auto">{tx('loading')}</output>}
        >
          <PerformanceStage
            save={save}
            back={() => viewStage(false)}
            board={() => viewStage(false, true)}
          />
        </Suspense>
      )}
      <Activity
        mode={
          performing || directing || orchestrating || reviewing
            ? 'hidden'
            : 'visible'
        }
      >
        <Header {...layout} />
        {team.active && !trial && <TeamNotice manage={layout.people} />}
        {files.over && <div className="cs-drop">{tx('dropHint')}</div>}
        {files.transfer.isPending && (
          <output className="cs-notice">{tx('importing')}</output>
        )}
        <Problem reason={files.transfer.error} dismiss={files.transfer.reset} />
        <Problem
          reason={reason}
          dismiss={() => store.setState({ failure: null })}
        />
        {trial && <TrialBar document={trial.edit.document} />}
        <div className="cs-stage" data-overlay={overlay} data-scenes={!!scenes}>
          {overlay && (
            <button
              type="button"
              aria-label={tx('close')}
              className="cs-veil"
              onClick={close}
            />
          )}
          {showLeft && !scenes && (
            <aside className="cs-left" aria-label={tx('panelMedia')}>
              <Shelf
                browse={
                  !sharedBranch && (
                    <Tool
                      label={tx('addInLibrary')}
                      onClick={() => store.getState().inspect('gallery', true)}
                    >
                      <Images />
                    </Tool>
                  )
                }
                compact={compact}
                busy={
                  files.transfer.isPending || (!!sharedBranch && !team.held)
                }
                add={() => input.current?.click()}
              />
            </aside>
          )}
          {scenes ? (
            <Suspense
              fallback={<output className="m-auto">{tx('loading')}</output>}
            >
              <Scenes
                showIndex={showLeft && !overlay}
                blocked={overlay}
                focus={focus}
                compact={compact}
                small={small}
                save={save}
              />
            </Suspense>
          ) : (
            <div className="cs-main" inert={overlay}>
              {view === 'cut' ? (
                <>
                  <Monitor />
                  <Filmstrip />
                </>
              ) : view === 'story' ? (
                <Storyboard />
              ) : (
                <Suspense
                  fallback={<output className="m-auto">{tx('loading')}</output>}
                >
                  <Board compact={compact} />
                </Suspense>
              )}
            </div>
          )}
          <Right
            active={showRight}
            save={save}
            capture={
              caps.shoots && caps.media && caps.skills && !sharedBranch
                ? () => begin('capture')
                : undefined
            }
          />
          {!scenes && !focus && !trial && <Rail compact={compact} />}
        </div>
      </Activity>
      {people && <TeamPanel close={() => manage(false)} />}
      {saving && <SaveVersion close={closeSave} />}
    </div>
  )
}
