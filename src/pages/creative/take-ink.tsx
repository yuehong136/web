import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowUpRight,
  Brush,
  CircleDot,
  Eraser,
  Eye,
  EyeOff,
  Redo2,
  SquareDashed,
  Trash2,
  Undo2,
} from 'lucide-react'
import { MAX_MARKS, type EditMark } from '@/api/image-edits'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { editNs, supportsTool } from '@/pages/images/edit-geometry'
import { Markup } from '@/pages/images/edit-overlay'
import { activeRegion } from './direction'
import { useInk, useSetup, useTake } from './shoot-store'
import { Tool, useText } from './common'

const tools = {
  pin: CircleDot,
  arrow: ArrowUpRight,
  box: SquareDashed,
  brush: Brush,
  erase: Eraser,
}
const options = Object.keys(tools) as EditMark['kind'][]
function useBrush() {
  const mode = useSetup<'strict' | 'guide'>((s) =>
    activeRegion(s) === 'mask' ? 'strict' : 'guide',
  )
  const tool = useSetup((s) => s.tool)
  const current = supportsTool(mode, tool)
    ? tool
    : mode === 'strict'
      ? 'box'
      : 'pin'
  return { mode, current }
}

export function InkOverlay() {
  const host = useRef<HTMLDivElement>(null)
  const [display, set] = useState(720)
  const store = useTake()
  const { mode, current } = useBrush()
  const [width, height] = useSetup((s) => s.source.size)
  const locked = useSetup((s) => s.source.locked || s.playing)
  const hidden = useSetup((s) => s.hidden)
  const radius = useSetup((s) => s.width)
  const { marks, selected } = useInk()
  const { selectInk, ink } = store.getState()
  useLayoutEffect(() => {
    const node = host.current
    if (!node) return
    const measure = () => set(Math.max(1, node.clientWidth))
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    measure()
    return () => observer.disconnect()
  }, [])
  return (
    <div className="cs-take-ink" ref={host}>
      <Markup
        size={{ width, height }}
        display={display}
        m={{
          task: { mode, marks },
          current,
          width: radius,
          index: selected,
          amount: 256,
          capacity: marks.length < MAX_MARKS,
          hidden,
          locked,
          focus: selectInk,
          add: (m) => ink([...marks, m]),
          replace: (i, m) => {
            if (marks[i] !== m)
              ink(
                marks.map((v, n) => (n === i ? m : v)),
                i,
              )
          },
          remove: (i) => ink(marks.filter((_, n) => i !== n)),
        }}
      />
    </div>
  )
}

export function InkTools() {
  const tx = useText(),
    { t } = useTranslation()
  const store = useTake(),
    { mode, current } = useBrush()
  const { mark, marks, undo, redo, selected } = useInk()
  const { ink, undoInk, source } = store.getState()
  const marksHidden = useSetup((s) => s.hidden)
  const off = source.locked
  return (
    <div className="cs-ink-tools" aria-label={tx('takeInkTools')}>
      {options
        .filter((t) => supportsTool(mode, t))
        .map((kind) => {
          const Icon = tools[kind]
          return (
            <Tool
              key={kind}
              disabled={off}
              label={t(editNs + 'tool.' + kind)}
              active={current === kind && !marksHidden}
              onClick={() =>
                store.setState({ tool: kind, hidden: false, playing: false })
              }
            >
              <Icon />
            </Tool>
          )
        })}
      <i />
      <Tool
        label={tx('undo')}
        shortcut="⌘ Z"
        disabled={off || !undo.length}
        onClick={() => undoInk()}
      >
        <Undo2 />
      </Tool>
      <Tool
        label={tx('redo')}
        shortcut="⌘ ⇧ Z"
        disabled={off || !redo.length}
        onClick={() => undoInk(true)}
      >
        <Redo2 />
      </Tool>
      <Tool
        label={tx('removeItem')}
        disabled={!mark || off}
        onClick={() => ink(marks.filter((_, i) => i !== selected))}
      >
        <Trash2 />
      </Tool>
      <Tool
        label={tx(marksHidden ? 'takeShow' : 'takeHide')}
        active={marksHidden}
        onClick={() => store.setState({ hidden: !marksHidden })}
      >
        {marksHidden ? <EyeOff /> : <Eye />}
      </Tool>
    </div>
  )
}

export function InkFields() {
  const tx = useText(),
    { t } = useTranslation(),
    store = useTake()
  const motion = useSetup((s) => s.operation === 'motion')
  const { current, mode } = useBrush()
  const { marks, mark, selected } = useInk()
  const { selectInk, ink } = store.getState()
  const width = useSetup((s) => s.width)
  const feather = useSetup((s) => s.feather)
  return (
    <>
      <p className="cs-muted">
        {tx(
          motion
            ? 'takeMaskMovie'
            : mode === 'strict'
              ? 'takeMaskHint'
              : 'takeGuideHint',
        )}
      </p>
      {(current === 'brush' || current === 'erase') && (
        <div className="cs-take-slider">
          <span>{t(editNs + 'width')}</span>
          <Slider
            aria-label={t(editNs + 'width')}
            min={50}
            max={4000}
            step={50}
            value={[width]}
            onValueChange={([n]) => store.setState({ width: n })}
          />
          <code>{width / 100}%</code>
        </div>
      )}
      {mode === 'strict' && (
        <div className="cs-take-slider">
          <span>{tx('takeFeather')}</span>
          <Slider
            aria-label={tx('takeFeather')}
            min={0}
            max={64}
            value={[feather]}
            onValueChange={([n]) => store.setState({ feather: n })}
          />
          <code>{tx('takePx', { n: feather })}</code>
        </div>
      )}
      {!!marks.length && (
        <div className="cs-mark-buttons">
          {marks.map((v, i) => (
            <button
              type="button"
              key={i}
              aria-pressed={selected === i}
              aria-label={t(editNs + 'note', { n: i + 1 })}
              onClick={() => selectInk(i)}
            >
              {v.kind === 'erase' ? <Eraser /> : i + 1}
            </button>
          ))}
          <small>{tx('takeInkCount', { n: marks.length })}</small>
        </div>
      )}
      {mark && mark.kind !== 'erase' && !motion && (
        <Textarea
          maxLength={600}
          rows={2}
          aria-label={t(editNs + 'note', { n: selected + 1 })}
          placeholder={t(editNs + 'noteHint')}
          value={mark.note}
          onChange={(e) =>
            ink(
              marks.map((m, i) =>
                i === selected ? { ...m, note: e.target.value } : m,
              ),
              selected,
            )
          }
        />
      )}
    </>
  )
}
