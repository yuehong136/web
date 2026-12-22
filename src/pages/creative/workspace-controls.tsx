import { useEffect, useEffectEvent, useState } from 'react'
import {
  ArrowUpFromLine,
  Blocks,
  Box,
  Clapperboard,
  Aperture,
  Columns3,
  GalleryVerticalEnd,
  Frame,
  GitBranch,
  History,
  ImagePlus,
  Keyboard,
  Layers,
  Maximize,
  MessagesSquare,
  Users,
  LockKeyhole,
  Minimize,
  PanelLeft,
  Redo2,
  Save,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  ListVideo,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  Dialog,
  DialogBody,
  DialogHeader,
  DialogTitle,
  DialogContent,
} from '@/components/ui/dialog'
import { useDesk, useSession } from './session'
import { useActions } from './actions'
import { useClock } from './transport'
import { type Label, Tool, useText } from './common'
import { isDirty, type Panel, type View } from './desk'
import { patchLayer } from './edit-policy'
import { clamp, FPS, indexCut } from './timeline'

export type Layout = {
  stage?: () => void
  screen?: () => void
  people?: () => void
  direct?: () => void
  agent?: () => void
  skills?: () => void
  shooting?: boolean
  compact: boolean
  tight?: boolean
  small: boolean
  focus: boolean
  focusMode: (value: boolean) => void
  save: () => void
}

function Keys({ close }: { close: () => void }) {
  const tx = useText()
  const { caps, sharedBranch } = useSession()
  const keys: [Label, string][] = [
    ['groupPlayback', 'Space'],
    ['nudge', '← / →'],
    ['stepSecond', 'Shift + ← / →'],
    ['split', 'S'],
    ['save', '⌘ / Ctrl + S'],
    ['undo', '⌘ / Ctrl + Z'],
    ['redo', '⌘ / Ctrl + Shift + Z'],
    ['removeItem', 'Delete'],
    ['focus', 'F'],
    ['escapePanel', 'Esc'],
  ]
  if (caps.director && caps.media && !sharedBranch) keys.push(['daName', 'A'])
  if (caps.shoots) keys.push(['direct', 'D'])
  if (caps.shoots && caps.media && caps.skills) keys.push(['skSkills', 'K'])
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{tx('guideKeys')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-form">
          {keys.map(([id, k]) => (
            <div className="cs-line" key={id}>
              <span>{tx(id)}</span>
              <kbd>{k}</kbd>
            </div>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
function useShortcuts({
  agent,
  direct,
  skills,
  save,
  focus,
  focusMode,
}: Layout) {
  const { store, library } = useSession()
  const toggle = useClock()
  const actions = useActions()
  const handle = useEffectEvent((e: KeyboardEvent) => {
    const el = e.target
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.altKey ||
      !(el instanceof HTMLElement) ||
      document.querySelector(
        '[role="dialog"],[role="alertdialog"],dialog[open]',
      )
    )
      return
    const s = store.getState()
    if (s.committing) return
    const key = e.key.toLowerCase()
    const command = e.ctrlKey || e.metaKey
    const typing = el.closest(
      'textarea, input, select, [contenteditable=true], [role=listbox], [role=menu], [role=combobox], [role=slider]',
    )
    if (command && key === 's' && !e.shiftKey) {
      e.preventDefault()
      if (typing) el.blur()
      if (isDirty(store.getState()) && !s.trial) save()
      return
    }
    if (typing) return
    if (command) {
      if (key === 'z') {
        e.preventDefault()
        s.undo(e.shiftKey)
      }
      return
    }
    if (key === 'escape') {
      if (s.trial) s.discard()
      else if (focus) focusMode(false)
      else if (s.mobile === 'left') store.setState({ mobile: null })
      else s.inspect(null)
      return
    }
    if (key === 'a' && !s.trial && !e.repeat && agent) {
      e.preventDefault()
      agent()
      return
    }
    if (key === 'k' && !s.trial && !e.repeat && skills) {
      e.preventDefault()
      skills()
      return
    }
    if (key === 'd' && !s.trial && !e.repeat && direct) {
      e.preventDefault()
      direct()
      return
    }
    if (key === 'f' && !e.repeat) {
      focusMode(!focus)
      return
    }
    if (
      key === ' ' &&
      (s.view === 'cut' || s.view === 'scenes') &&
      !el.closest('button,a,video,audio,[role=radio]')
    ) {
      e.preventDefault()
      if (!e.repeat) toggle()
      return
    }
    if (s.trial) return
    if (key === 's' && s.view === 'cut' && !e.repeat) {
      actions.cut()
      return
    }
    const board = s.view === 'board'
    if (
      s.view !== 'scenes' &&
      (key === 'backspace' || key === 'delete') &&
      (board ? s.layer : s.focus) &&
      !e.repeat
    ) {
      e.preventDefault()
      actions.remove()
      return
    }
    const horizontal = key === 'arrowleft' ? -1 : key === 'arrowright' ? 1 : 0
    const vertical = key === 'arrowup' ? -1 : key === 'arrowdown' ? 1 : 0
    if (
      !(horizontal || vertical) ||
      el.closest('[role=radiogroup],audio,video')
    )
      return
    if (board && s.layer) {
      const layer = s.doc.board.layers.find((l) => l.id === s.layer)
      if (!layer) return
      e.preventDefault()
      const delta = e.shiftKey ? 10 : 1
      const patch = {
        x: clamp(layer.x + delta * horizontal, -1000, 1000),
        y: clamp(layer.y + delta * vertical, -1000, 1000),
      }
      s.edit(
        (doc) => ({ document: patchLayer(doc, layer.id, patch) }),
        'move-' + layer.id,
      )
    } else if ((s.view === 'cut' || s.view === 'scenes') && horizontal) {
      e.preventDefault()
      const frame = Math.max(0, s.frame + horizontal * (e.shiftKey ? FPS : 1))
      const item = indexCut(s.doc, library)
      s.move(frame, item.at(Math.min(frame, item.length - 1))?.clip.id ?? '')
    }
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => handle(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

export function Header(layout: Layout) {
  const { focus, focusMode, compact, small, save } = layout
  const { store, data, caps, team, sharedBranch } = useSession()
  const tx = useText()
  const concise = compact || (!!layout.agent && layout.tight)
  const trial = useDesk((s) => !!s.trial)
  const view = useDesk((s) => s.view)
  const dirty = useDesk(isDirty)
  const canUndo = useDesk((s) => !!s.past.length && !s.committing)
  const canRedo = useDesk((s) => !!s.future.length && !s.committing)
  const media = useDesk((s) => (compact ? s.mobile === 'left' : s.left))
  const branch = data.branches.find((b) => b.id === data.revision.branch_id)
  const [keys, showKeys] = useState(false)
  useShortcuts(layout)
  const tabs: [View, LucideIcon][] = [
    ['board', Frame],
    ['story', Columns3],
    ['cut', Clapperboard],
  ]
  if (caps.production || sharedBranch)
    tabs.splice(2, 0, ['scenes', GalleryVerticalEnd])
  const inspect = (panel: Panel) => store.getState().inspect(panel, true)
  return (
    <header className="cs-header" data-agent={!!layout.agent}>
      <div className="cs-heading">
        {!focus && (
          <Tool
            label={tx(view === 'scenes' ? 'sceneIndex' : 'toggleMedia')}
            active={media}
            disabled={trial}
            onClick={() =>
              store.setState(
                compact
                  ? { mobile: media ? null : 'left', left: true }
                  : { left: !media, mobile: null },
              )
            }
          >
            <PanelLeft />
          </Tool>
        )}
        <button
          type="button"
          className="cs-name"
          disabled={trial}
          onClick={sharedBranch ? layout.people : () => inspect('history')}
          title={data.project.title}
        >
          <strong>{data.project.title}</strong>
          <span>
            <GitBranch />
            <span className="cs-branch" title={branch?.title}>
              {branch?.title}
            </span>{' '}
            · {tx('vLabel', { n: data.revision.number })}
            {dirty && !trial && <b aria-label={tx('unsaved')} />}
          </span>
        </button>
        {caps.collaboration && !focus && !trial && (
          <Tool label={tx('tmTeam')} active={team.held} onClick={layout.people}>
            {team.status.data?.checkout ? <LockKeyhole /> : <Users />}
          </Tool>
        )}
      </div>
      <SegmentedControl
        value={view}
        iconOnly={small}
        disabled={trial}
        aria-label={tx('viewChoice')}
        size="sm"
        options={tabs.map(([value, Icon]) => ({
          value,
          label: tx(value),
          icon: <Icon />,
        }))}
        onValueChange={store.getState().setView}
      />
      <div className="cs-header-actions">
        {layout.stage && !trial && !focus && (
          <Button
            variant="outline"
            size={concise ? 'icon-sm' : 'sm'}
            className="cs-launch-stage"
            aria-label={tx('pgLab')}
            title={tx('pgLab')}
            onClick={layout.stage}
          >
            <Box />
            {!concise && tx('pgShort')}
          </Button>
        )}
        {!!layout.agent && !trial && !focus && (
          <Button
            variant="secondary"
            size={small ? 'icon-sm' : 'sm'}
            className="cs-launch-agent border-accent-line bg-accent-soft text-accent-fg"
            aria-label={tx('daName')}
            aria-keyshortcuts="A"
            title={tx('daLaunch') + ' · A'}
            onClick={layout.agent}
          >
            <Sparkles />
            {!small && <span>{tx('daAgent')}</span>}
          </Button>
        )}
        {!!layout.skills && !trial && !focus && (
          <Button
            variant="secondary"
            size={concise ? 'icon-sm' : 'sm'}
            className="cs-launch-skills"
            aria-label={tx('skSkills')}
            aria-keyshortcuts="K"
            title={tx('skDesk') + ' · K'}
            onClick={layout.skills}
          >
            <Blocks />
            {!concise && tx('skSkills')}
          </Button>
        )}
        {!!layout.direct && !trial && !focus && (
          <Button
            variant="outline"
            size={concise ? 'icon-sm' : 'sm'}
            className="cs-launch-take"
            aria-label={tx('direct')}
            aria-keyshortcuts="D"
            data-active={layout.shooting}
            title={tx('direct') + ' · D'}
            onClick={layout.direct}
          >
            <Aperture />
            {!concise && tx('direct')}
          </Button>
        )}
        {!trial && !focus && (
          <>
            <Tool
              label={tx('undo')}
              shortcut="⌘ Z"
              disabled={!canUndo}
              onClick={() => store.getState().undo()}
            >
              <Undo2 />
            </Tool>
            <Tool
              label={tx('redo')}
              shortcut="⌘ ⇧ Z"
              disabled={!canRedo}
              onClick={() => store.getState().undo(true)}
            >
              <Redo2 />
            </Tool>
          </>
        )}
        <Tool
          label={tx(focus ? 'exitFocus' : 'focus')}
          shortcut="F"
          onClick={() => focusMode(!focus)}
        >
          {focus ? <Minimize /> : <Maximize />}
        </Tool>
        {!focus && !trial && (
          <>
            {layout.screen && (
              <Button
                size={concise ? 'icon-sm' : 'sm'}
                variant="ghost"
                className="cs-open-screen"
                aria-label={tx('rvScreenDesk')}
                title={tx('rvScreenDesk')}
                onClick={layout.screen}
              >
                <MessagesSquare />
                {!concise && tx('rvScreen')}
              </Button>
            )}
            {!compact && (
              <Tool label={tx('guideKeys')} onClick={() => showKeys(true)}>
                <Keyboard />
              </Tool>
            )}
            {compact ? (
              <Tool label={tx('save')} disabled={!dirty} onClick={save}>
                <Save />
              </Tool>
            ) : (
              <Button
                size="sm"
                disabled={!dirty}
                variant="outline"
                onClick={save}
              >
                <Save />
                {tx(dirty ? 'save' : 'saved')}
              </Button>
            )}
            {!sharedBranch && (
              <Button
                size={small ? 'icon-sm' : 'sm'}
                aria-label={tx('export')}
                onClick={() => inspect('export')}
              >
                <ArrowUpFromLine />
                {!small && tx('export')}
              </Button>
            )}
          </>
        )}
      </div>
      {keys && <Keys close={() => showKeys(false)} />}
    </header>
  )
}

export function Rail({ compact }: { compact: boolean }) {
  const tx = useText()
  const { store, caps, sharedBranch } = useSession()
  const board = useDesk((s) => s.view === 'board')
  const right = useDesk((s) =>
    compact && s.mobile !== 'right' ? null : s.right,
  )
  const tools: [Panel, LucideIcon][] = [
    board ? ['layers', Layers] : ['properties', SlidersHorizontal],
    ['generate', ImagePlus],
    ['recipe', ListVideo],
    ['history', History],
  ]
  if (sharedBranch) tools.splice(1, 1)
  if (sharedBranch) tools.pop()
  if (caps.planner && (!caps.director || !caps.media || sharedBranch))
    tools.splice(1, 0, ['agent', Sparkles])
  return (
    <fieldset className="cs-rail" aria-label={tx('workspaceTools')}>
      {tools.map(([id, Icon]) => (
        <Button
          key={id}
          size="sm"
          className="text-xs whitespace-normal"
          variant={right === id ? 'secondary' : 'ghost'}
          aria-pressed={right === id}
          onClick={() =>
            store.getState().inspect(right === id ? null : id, true)
          }
        >
          <Icon />
          <span>{tx(id)}</span>
        </Button>
      ))}
    </fieldset>
  )
}
