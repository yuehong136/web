import { type PointerEvent } from 'react'
import {
  Blocks,
  Undo2,
  Crosshair,
  Diamond,
  DiamondMinus,
  DiamondPlus,
  MoveHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Slider } from '@/components/ui/slider'
import { Button } from '@/components/ui/button'
import { Tool, useText } from './common'
import { useSetup, useTake } from './shoot-store'
import { aimAt } from './take-window'
import { useSession } from './session'
import { makeEdition, pack, recordMove } from './skill-model'
import { TakeFraming } from './take-framing'
import { ProjectCameras } from './project-cameras'
import { tc } from './take-strip'

function useAim() {
  const { frame } = useSetup((s) => s.range)
  const keys = useSetup((s) => s.keys)
  const current = keys.findIndex((k) => k.at === frame)
  const aim = aimAt(keys, frame)
  return { keys, frame, current, aim, full: keys.length >= 8 && current < 0 }
}

export function Cross() {
  const tx = useText(),
    draft = useTake()
  const { aim, full } = useAim()
  const disabled = useSetup((s) => s.playing || s.source.locked)
  const place = (e: PointerEvent<HTMLButtonElement>) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    draft.getState().aim({
      ...aim,
      x: ((e.clientX - left) / width) * 1000,
      y: ((e.clientY - top) / height) * 1000,
    })
  }
  if (disabled || full) return null
  return (
    <button
      type="button"
      className="cs-take-target"
      aria-label={tx('takeAim')}
      onPointerDown={(e) => {
        if (e.isPrimary && e.button === 0) {
          e.currentTarget.setPointerCapture(e.pointerId)
          place(e)
        }
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e)
      }}
      onClick={(e) => {
        if (e.detail === 0) draft.getState().aim({ ...aim, x: 500, y: 500 })
      }}
      onKeyDown={(e) => {
        const delta = e.shiftKey ? 50 : 5
        const x =
          e.key === 'ArrowLeft' ? -delta : e.key === 'ArrowRight' ? delta : 0
        const y =
          e.key === 'ArrowUp' ? -delta : e.key === 'ArrowDown' ? delta : 0
        if (x || y) {
          e.preventDefault()
          draft.getState().aim({ ...aim, x: aim.x + x, y: aim.y + y })
        }
      }}
    >
      <Crosshair style={{ left: aim.x / 10 + '%', top: aim.y / 10 + '%' }} />
    </button>
  )
}

export function CameraFields() {
  const tx = useText(),
    draft = useTake()
  const { keys, current, aim, full } = useAim()
  const { caps, store } = useSession()
  const crop = useSetup((s) => s.crop)
  const undo = useSetup((s) => s.skillUndo)
  const editing = useSetup((s) => s.skillEdit)
  const { start, end } = useSetup((s) => s.range)
  const preset = [
    ['takePush', ZoomIn, 100, 124, 500, 500],
    ['takePull', ZoomOut, 124, 100, 500, 500],
    ['takePan', MoveHorizontal, 132, 132, 100, 900],
  ] as const
  return (
    <>
      {!!caps.skills && undo && keys === undo.applied && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            draft.setState({
              keys: undo.before,
              crop: undo.crop,
              skillUndo: undefined,
              playing: false,
            })
          }
        >
          <Undo2 />
          {tx('skBackManual')}
        </Button>
      )}
      <TakeFraming
        crop={crop}
        keys={keys}
        change={(v) => draft.setState({ crop: v, playing: false })}
      />
      <div className="cs-line">
        <strong>{tx('takePresets')}</strong>
        <small>{tx('takeEase')}</small>
      </div>
      <div className="cs-take-presets">
        {preset.map(([title, Icon, a, b, x, y]) => (
          <Button
            key={title}
            variant="outline"
            size="sm"
            disabled={end - start < 2}
            onClick={() =>
              draft.setState({
                playing: false,
                range: { start, end, frame: start },
                keys: [
                  { at: start, zoom: a, x, y: 500 },
                  { at: end - 1, zoom: b, x: y, y: 500 },
                ],
              })
            }
          >
            <Icon />
            {tx(title)}
          </Button>
        ))}
      </div>
      <ProjectCameras />
      <div className="cs-line">
        <strong>
          {tx('takeKeyframes')} <small>{keys.length} / 8</small>
        </strong>
        {current < 0 ? (
          <Tool
            label={tx('takeAddKey')}
            shortcut="K"
            disabled={full}
            onClick={() => draft.getState().aim(aim)}
          >
            <DiamondPlus />
          </Tool>
        ) : (
          <Tool
            label={tx('takeDeleteKey')}
            disabled={current === 0 || current === keys.length - 1}
            onClick={() =>
              draft.setState({ keys: keys.filter((_, i) => i !== current) })
            }
          >
            <DiamondMinus />
          </Tool>
        )}
      </div>
      <div className="cs-move-keys">
        {keys.map((key, i) => (
          <button
            type="button"
            key={key.at}
            aria-pressed={current === i}
            onClick={() => draft.getState().seek(key.at)}
          >
            <Diamond />
            <code>{tc(key.at)}</code>
            <span>{key.zoom}%</span>
          </button>
        ))}
      </div>
      {caps.skills && (
        <Button
          size="sm"
          variant="ghost"
          disabled={keys.length < 2}
          onClick={() => {
            if (!editing)
              draft.setState({
                playing: false,
                skillEdit: makeEdition(pack(tx('skCamera'), recordMove(keys))),
              })
            store.setState({ crafting: true })
          }}
        >
          <Blocks />
          {tx(editing ? 'skUnsaved' : 'skFromClip')}
        </Button>
      )}
      <p className="cs-muted">{tx(full ? 'takeKeyLimit' : 'takeAimHint')}</p>
      {(
        [
          ['zoom', 'takeZoom', 100, 250],
          ['x', 'takeX', 0, 1000],
          ['y', 'takeY', 0, 1000],
        ] as const
      ).map(([field, label, min, max]) => (
        <div className="cs-take-slider" key={field}>
          <span>{tx(label)}</span>
          <Slider
            disabled={full}
            min={min}
            max={max}
            step={1}
            aria-label={tx(label)}
            value={[Math.round(aim[field])]}
            onValueChange={([n]) =>
              draft.getState().aim({ ...aim, [field]: n })
            }
          />
          <code>{Math.round(aim[field]) / (field === 'zoom' ? 1 : 10)}%</code>
        </div>
      ))}
    </>
  )
}
