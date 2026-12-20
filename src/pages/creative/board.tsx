import {
  Hand,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Scan,
  Square,
  Type,
  Layers,
  TextCursorInput,
} from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { type Layer } from '@/api/creative-document'
import { ASSET_DRAG, useActions } from './actions'
import { Tool, useText } from './common'
import { liveDocument } from './desk'
import { createDrawing, type Drawing, type Instrument } from './drawing-scene'
import { addLayer, newLayer, patchLayer } from './edit-policy'
import { useMedia } from './media'
import { useDesk, useSession } from './session'
import { InlineCaption } from './inline-caption'

function Loaded({
  id,
  drawing,
}: {
  id: string
  drawing: RefObject<Drawing | undefined>
}) {
  const space = useSession()
  const { url, isError } = useMedia(space, space.library.get(id))
  useEffect(() => {
    const scene = drawing.current
    if (!scene) return
    if (isError) {
      space.store.setState({ failure: 'media_offline' })
      return
    }
    if (!url) return
    const source = new Image()
    source.onload = () => scene.image(id, source)
    source.onerror = () => space.store.setState({ failure: 'media_offline' })
    source.src = url
    return () => {
      source.onload = null
      source.onerror = null
      scene.image(id)
    }
  }, [url, isError, id, drawing, space.store])
  return null
}

export function Board() {
  const { caps, store, library } = useSession()
  const tx = useText()
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<Drawing | undefined>(undefined)
  const live = useDesk((s) => liveDocument(s).board)
  const active = useDesk((s) => s.layer)
  const trial = useDesk((s) => s.trial)
  const prev = useDesk((s) => s.doc.board)
  const [editing, setEditing] = useState<Layer>()
  const field = useRef<HTMLTextAreaElement>(null)
  const [before, compare] = useState(false)
  const board = trial && before ? prev : live
  const [zoom, scale] = useState(1)
  const [brush, tool] = useState<Instrument>({
    tool: 'select',
    color: '#f5663e',
    size: 9,
  })
  const [width, height] = caps.formats[board.format]
  const caption = board.layers.find(
    (l) => l.id === active && l.kind === 'text' && l.visible && !l.locked,
  )
  useLayoutEffect(() => {
    const drawing = createDrawing(host.current!, {
      caps,
      select: (id) => store.setState({ layer: id, group: null }),
      activate: (layer) => {
        if (layer.kind === 'text') setEditing(layer)
        else store.getState().inspect('layers', true)
      },
      change: (id, patch) =>
        store
          .getState()
          .edit((doc) => ({ document: patchLayer(doc, id, patch), focus: id })),
      stroke: (layer) => store.getState().edit((doc) => addLayer(doc, layer)),
    })
    scene.current = drawing
    return () => {
      drawing.destroy()
      scene.current = undefined
    }
  }, [caps, store])
  useLayoutEffect(() => {
    scene.current?.update({
      board,
      active,
      locked: !!trial,
      brush,
      zoom,
      caption:
        editing && field.current
          ? { layer: editing, input: field.current }
          : undefined,
    })
  }, [board, active, trial, brush, zoom, caps, editing])
  const actions = useActions()
  function add(layer: Layer) {
    if (layer.kind === 'text') {
      tool({ ...brush, tool: 'select' })
      setEditing(layer)
      return
    }
    if (store.getState().edit((doc) => addLayer(doc, layer))) {
      tool({ ...brush, tool: 'select' })
      store.getState().inspect('layers', true)
    }
  }
  const files = Array.from(
    new Set(
      board.layers.flatMap((l) =>
        l.asset_id && l.visible ? [l.asset_id] : [],
      ),
    ),
  )
  const buttons = [
    ['select', MousePointer2],
    ['hand', Hand],
    ['ink', PenTool],
  ] as const
  return (
    <div
      className="cs-board"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(ASSET_DRAG)) e.preventDefault()
      }}
      onDrop={(e) => {
        const a = library.get(e.dataTransfer.getData(ASSET_DRAG))
        if (a?.kind === 'image') {
          e.preventDefault()
          actions.append(a)
        }
      }}
    >
      <div
        className="cs-board-viewport"
        onPointerDownCapture={(event) => {
          if (field.current && event.target !== field.current)
            field.current.blur()
        }}
      >
        <section
          className="cs-board-canvas"
          ref={host}
          aria-label={tx('board')}
        />
        {editing && !trial && (
          <InlineCaption
            key={editing.id}
            layer={editing}
            input={field}
            finish={() => setEditing(undefined)}
          />
        )}
      </div>
      {files.map((id) => (
        <Loaded key={id} id={id} drawing={scene} />
      ))}
      <div className="cs-board-dock">
        {trial ? (
          <div className="cs-tools">
            <Button
              size="sm"
              variant={before ? 'secondary' : 'ghost'}
              onClick={() => compare(true)}
            >
              {tx('before')}
            </Button>
            <Button
              size="sm"
              variant={!before ? 'secondary' : 'ghost'}
              onClick={() => compare(false)}
            >
              {tx('after')}
            </Button>
          </div>
        ) : (
          <>
            <div className="cs-tools">
              {buttons.map(([id, Icon]) => (
                <Tool
                  key={id}
                  active={brush.tool === id}
                  label={tx(id)}
                  onClick={() => tool({ ...brush, tool: id })}
                >
                  <Icon />
                </Tool>
              ))}
              {caption && (
                <Tool
                  label={tx('inlineEdit')}
                  onClick={() => setEditing(caption)}
                >
                  <TextCursorInput />
                </Tool>
              )}
              <Tool
                disabled={!caps.fonts.length}
                label={tx('addText')}
                onClick={() =>
                  add(
                    newLayer('text', {
                      font: caps.fonts[0].key,
                      size: 64,
                      text: tx('text'),
                      x: 150,
                      y: 390,
                      width: 750,
                      height: 200,
                      color: board.color === '#ffffff' ? '#292828' : '#ffffff',
                    }),
                  )
                }
              >
                <Type />
              </Tool>
              <Tool
                label={tx('addRect')}
                onClick={() =>
                  add(
                    newLayer('rect', {
                      x: 240,
                      y: 260,
                      width: 490,
                      height: 270,
                      color: brush.color,
                    }),
                  )
                }
              >
                <Square />
              </Tool>
              <Tool
                label={tx('openLayers')}
                onClick={() => store.getState().inspect('layers', true)}
              >
                <Layers />
              </Tool>
            </div>
            {brush.tool === 'ink' && (
              <div className="cs-tools">
                <Input
                  type="color"
                  value={brush.color}
                  aria-label={tx('color')}
                  onChange={(e) => tool({ ...brush, color: e.target.value })}
                />
                <Slider
                  aria-label={tx('lineSize')}
                  min={1}
                  max={120}
                  value={[brush.size]}
                  onValueChange={([size]) => tool({ ...brush, size })}
                />
              </div>
            )}
          </>
        )}
        <div className="cs-tools">
          <Tool
            label={tx('canvasOut')}
            onClick={() => scale(Math.max(0.25, zoom - 0.25))}
          >
            <Minus />
          </Tool>
          <code>{Math.round(zoom * 100)}%</code>
          <Tool
            label={tx('canvasIn')}
            onClick={() => scale(Math.min(5, zoom + 0.25))}
          >
            <Plus />
          </Tool>
          <Tool
            label={tx('zoomFit')}
            onClick={() => {
              scale(1)
              scene.current?.reset()
            }}
          >
            <Scan />
          </Tool>
        </div>
        <code>
          {width} × {height}
        </code>
      </div>
    </div>
  )
}
