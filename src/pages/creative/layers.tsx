import { useId, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  PenTool,
  Image as Picture,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react'
import { newId } from '@/api/creative'
import type { Layer } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import { LayerRotation } from './layer-rotation'
import { useActions } from './actions'
import { centre } from './board-geometry'
import { rig } from './character'
import { poseChange } from './character-motion'
import { Poster } from './media'
import { Aspect, Tool, useText } from './common'
import { addLayer, patchLayer } from './edit-policy'
import { Numeric } from './inspector'
import { useDesk, useSession } from './session'
import { clamp, reorder } from './timeline'

function LayerDetails({ layer }: { layer: Layer }) {
  const { caps, store, library } = useSession()
  const tx = useText()
  const id = useId()
  const [content, setContent] = useState<string>()
  const set = (patch: Partial<Layer>, group?: string) => {
    const state = store.getState()
    const name = group ? layer.id + group : undefined
    if (layer.kind === 'image')
      return poseChange(
        state,
        library,
        caps.formats[state.doc.board.format],
        layer.id,
        patch,
        name,
      )
    return state.edit(
      (doc) => ({ document: patchLayer(doc, layer.id, patch) }),
      name,
    )
  }
  return (
    <fieldset className="cs-form" disabled={layer.locked}>
      {layer.kind === 'text' && (
        <>
          <Label htmlFor={id}>
            {tx('editText')}
            <Textarea
              id={id}
              rows={2}
              value={content ?? layer.text}
              maxLength={280}
              onChange={(e) => {
                const text = e.target.value
                if (
                  text.trim() &&
                  text.split('\n').length <= 11 &&
                  set({ text }, 'text')
                )
                  setContent(undefined)
                else setContent(text)
              }}
              onBlur={() => setContent(undefined)}
            />
          </Label>
          <Select
            value={layer.font}
            disabled={layer.locked}
            onValueChange={(font) => set({ font })}
          >
            <SelectTrigger aria-label={tx('font')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {caps.fonts.map((font) => (
                <SelectItem key={font.key} value={font.key}>
                  {font.family}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="cs-muted">{tx('fontHint')}</span>
        </>
      )}
      {layer.kind === 'image' && (
        <SegmentedControl
          aria-label={tx('contents')}
          size="sm"
          value={layer.fit}
          onValueChange={(fit) => set({ fit })}
          options={(['contain', 'cover'] as const).map((value) => ({
            value,
            label: tx(value),
            disabled: layer.locked,
          }))}
        />
      )}
      <div className="cs-fields">
        {layer.kind !== 'image' && (
          <Label htmlFor={id + '-color'}>
            {tx('color')}
            <Input
              type="color"
              id={id + '-color'}
              value={layer.color}
              onChange={(e) => set({ color: e.target.value }, 'color')}
            />
          </Label>
        )}
        {(layer.kind === 'text' || layer.kind === 'ink') && (
          <Numeric
            label={tx(layer.kind === 'text' ? 'fontSize' : 'lineSize')}
            min={1}
            max={300}
            value={layer.size}
            change={(size) => set({ size })}
          />
        )}
        <Numeric
          label={tx('opacity') + ' %'}
          max={100}
          value={layer.opacity}
          change={(opacity) => set({ opacity })}
        />
      </div>
      <div className="cs-fields">
        {(['x', 'y', 'width', 'height'] as const).map((key) => {
          const span = key === 'width' || key === 'height'
          return (
            <Numeric
              key={key}
              label={
                tx(key === 'x' ? 'xPos' : key === 'y' ? 'yPos' : key) + ' ‰'
              }
              min={span ? 1 : -1000}
              max={span ? 2000 : 1000}
              value={layer[key]}
              change={(v) => set({ [key]: v })}
            />
          )
        })}
      </div>
      {layer.kind === 'image' && caps.pivots && (
        <details className="cs-joint">
          <summary>{tx('lanPivot')}</summary>
          <div className="cs-fields">
            {(['x', 'y'] as const).map((key) => (
              <Numeric
                key={key}
                label={tx(key === 'x' ? 'lanPivotX' : 'lanPivotY') + ' ‰'}
                max={1000}
                value={(layer.pivot ?? centre)[key]}
                change={(v) =>
                  set({ pivot: { ...(layer.pivot ?? centre), [key]: v } })
                }
              />
            ))}
          </div>
          <span className="cs-muted">{tx('lanJointHint')}</span>
        </details>
      )}
    </fieldset>
  )
}

export function LayersPanel() {
  const tx = useText()
  const space = useSession()
  const { store, library, sharedBranch } = space
  const { remove, lock } = useActions()
  const board = useDesk((s) => s.doc.board)
  const focus = useDesk((s) => s.layer)
  const index = board.layers.findIndex((l) => l.id === focus)
  const layer = board.layers[index]
  const icons = { text: Type, image: Picture, rect: Square, ink: PenTool }
  const move = (by: number) =>
    store.getState().edit((doc) => ({
      document: {
        ...doc,
        board: {
          ...doc.board,
          layers: reorder(doc.board.layers, index, index + by),
        },
      },
    }))
  const clone = () =>
    store.getState().edit((doc) =>
      addLayer(doc, {
        ...layer,
        id: newId(),
        locked: false,
        x: clamp(layer.x + 24, -1000, 1000),
        y: clamp(layer.y + 24, -1000, 1000),
      }),
    )
  return (
    <div className="cs-form">
      <Aspect
        value={board.format}
        onChange={(format) =>
          store.getState().edit((doc) => ({
            document: { ...doc, board: { ...doc.board, format } },
          }))
        }
      />
      <div className="cs-line">
        <span>{tx('background')}</span>
        <Input
          className="w-12 p-1"
          type="color"
          value={board.color}
          aria-label={tx('background')}
          onChange={(e) => {
            const color = e.target.value
            store.getState().edit(
              (doc) => ({
                document: { ...doc, board: { ...doc.board, color } },
              }),
              'board-color',
            )
          }}
        />
      </div>
      {layer?.kind === 'image' && space.caps.pivots && (
        <LayerRotation layer={layer} linked={!!rig(board, library)} />
      )}
      {!board.layers.length && <p>{tx('noLayers')}</p>}
      <div className="cs-layer-list">
        {board.layers.toReversed().map((l) => {
          const Icon = icons[l.kind]
          const image = l.asset_id && library.get(l.asset_id)
          const title =
            l.kind === 'text'
              ? l.text
              : l.asset_id
                ? library.get(l.asset_id)?.name
                : tx(l.kind)
          return (
            <div className="cs-line" data-current={l.id === focus} key={l.id}>
              <button
                className="cs-layer-name"
                type="button"
                aria-pressed={l.id === focus}
                onClick={() => store.setState({ layer: l.id, group: null })}
              >
                {image ? (
                  <span className="cs-part-icon">
                    <Poster space={space} asset={image} />
                  </span>
                ) : (
                  <Icon />
                )}
                <span className="truncate">{title}</span>
              </button>
              <Tool
                label={tx(l.visible ? 'hide' : 'show') + ' · ' + title}
                disabled={l.locked}
                onClick={() =>
                  store.getState().edit((doc) => ({
                    document: patchLayer(doc, l.id, { visible: !l.visible }),
                  }))
                }
              >
                {l.visible ? <Eye /> : <EyeOff />}
              </Tool>
              <Tool
                label={tx(l.locked ? 'unlock' : 'lock') + ' · ' + title}
                disabled={!!sharedBranch}
                onClick={() => lock(l.id)}
              >
                {l.locked ? <Lock /> : <Unlock />}
              </Tool>
            </div>
          )
        })}
      </div>
      {layer && (
        <>
          <div className="cs-row">
            <Tool
              label={tx('up')}
              disabled={layer.locked || index === board.layers.length - 1}
              onClick={() => move(1)}
            >
              <ChevronUp />
            </Tool>
            <Tool
              label={tx('down')}
              disabled={layer.locked || index <= 0}
              onClick={() => move(-1)}
            >
              <ChevronDown />
            </Tool>
            <Tool label={tx('duplicate')} onClick={clone}>
              <Copy />
            </Tool>
            <Button
              variant="ghost"
              size="sm"
              disabled={layer.locked}
              onClick={() => remove(layer.id)}
            >
              <Trash2 />
              {tx('remove')}
            </Button>
          </div>
          <LayerDetails key={focus} layer={layer} />
        </>
      )}
    </div>
  )
}
