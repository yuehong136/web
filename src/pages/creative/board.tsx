import {
  Hand,
  Minus,
  MousePointer2,
  Orbit,
  PenTool,
  Plus,
  Scan,
  Square,
  Type,
  Layers,
  TextCursorInput,
} from 'lucide-react'
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useSearchParams } from 'react-router-dom'
import { requestedRender } from './recent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import type { Cut, Layer } from '@/api/creative-document'
import { ASSET_DRAG, useActions } from './actions'
import { Tool, useText } from './common'
import { FrameReview } from './frame-review'
import { createDrawing, type Drawing, type Instrument } from './drawing-scene'
import { addLayer, newLayer } from './edit-policy'
import { rig } from './character'
import { dependents, poseChange } from './character-motion'
import { PoseBar, PartsSheet } from './pose-bar'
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

type Artboard = Cut['board']

function BoardImages({
  board,
  drawing,
}: {
  board: Artboard
  drawing: RefObject<Drawing | undefined>
}) {
  const files = Array.from(
    new Set(
      board.layers.flatMap((l) =>
        l.asset_id && l.visible ? [l.asset_id] : [],
      ),
    ),
  )

  return files.map((id) => <Loaded key={id} id={id} drawing={drawing} />)
}

function BoardZoom({
  zoom,
  scale,
  reset,
  board,
}: {
  zoom: number
  scale: (value: number) => void
  reset?: () => void
  board: Artboard
}) {
  const tx = useText()
  const { caps } = useSession()
  const [width, height] = caps.formats[board.format]
  return (
    <>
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
            reset?.()
          }}
        >
          <Scan />
        </Tool>
      </div>
      <code>
        {width} × {height}
      </code>
    </>
  )
}

export function BoardProof({ board, zoom }: { board: Artboard; zoom: number }) {
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<Drawing | undefined>(undefined)
  const { caps } = useSession()
  useLayoutEffect(() => {
    const drawing = createDrawing(host.current!, { caps })
    scene.current = drawing
    return () => {
      drawing.destroy()
      scene.current = undefined
    }
  }, [caps])
  useLayoutEffect(() => {
    scene.current?.update({
      board,
      active: '',
      locked: true,
      brush: { tool: 'select', color: board.color, size: 1 },
      zoom,
    })
  }, [board, zoom, caps])
  return (
    <>
      <div
        aria-hidden="true"
        ref={host}
        className="pointer-events-none absolute inset-0"
      />
      <BoardImages board={board} drawing={scene} />
    </>
  )
}

function BoardReview({ before, after }: { before: Artboard; after: Artboard }) {
  const { caps } = useSession()
  const [zoom, scale] = useState(1)
  const ratio = (board: Artboard) => {
    const [w, h] = caps.formats[board.format]
    return w / h
  }
  return (
    <div className="cs-monitor">
      <div className="cs-program">
        <FrameReview
          startPaired={
            before.layers.some(
              (layer, i) =>
                layer.kind === 'text' && layer.text !== after.layers[i]?.text,
            ) ||
            after.layers.some(
              (layer, i) =>
                layer.kind === 'text' && layer.text !== before.layers[i]?.text,
            )
          }
          previousRatio={ratio(before)}
          ratio={ratio(after)}
          before={<BoardProof board={before} zoom={zoom} />}
          after={<BoardProof board={after} zoom={zoom} />}
          tools={<BoardZoom zoom={zoom} scale={scale} board={after} />}
        />
      </div>
    </div>
  )
}

const RenderPanel = lazy(() =>
  import('./render-panel').then((m) => ({ default: m.RenderPanel })),
)

export function Board({ compact = false }: { compact?: boolean }) {
  const { caps, store, library, sharedBranch } = useSession()
  const [params, setParams] = useSearchParams()
  const version = requestedRender(params)
  const [rendering, showRendering] = useState(false)
  const canRender = caps.skill_render && caps.media && !sharedBranch
  const tx = useText()
  const host = useRef<HTMLDivElement>(null)
  const scene = useRef<Drawing | undefined>(undefined)
  const active = useDesk((s) => s.layer)
  const trial = useDesk((s) => s.trial)
  const board = useDesk((s) => s.doc.board)
  const skeleton = caps.pivots ? rig(board, library) : undefined
  const [expanded, setExpanded] = useState(false)
  const sheet = !!skeleton && expanded && !trial
  const [editing, setEditing] = useState<Layer>()
  const field = useRef<HTMLTextAreaElement>(null)
  const [zoom, scale] = useState(1)
  const [brush, tool] = useState<Instrument>({
    tool: 'select',
    color: '#f5663e',
    size: 9,
  })
  const apply = useEffectEvent((id: string, patch: Partial<Layer>) =>
    poseChange(
      store.getState(),
      library,
      caps.formats[board.format],
      id,
      patch,
    ),
  )
  const linked = useEffectEvent((id: string, patch: Partial<Layer>) =>
    skeleton && store.getState().linkParts
      ? dependents(
          store.getState().doc,
          library,
          id,
          patch,
          caps.formats[board.format],
        )
      : [],
  )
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
      change: (id, patch) => apply(id, patch),
      linked: (id, patch) => linked(id, patch),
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
      {trial && (
        <BoardReview before={board} after={trial.edit.document.board} />
      )}
      {skeleton && !trial && (
        <PoseBar
          skeleton={skeleton}
          handset={compact}
          sheet={sheet}
          setSheet={setExpanded}
        />
      )}
      {skeleton && sheet && (
        <PartsSheet skeleton={skeleton} close={() => setExpanded(false)} />
      )}
      <div
        hidden={!!trial || sheet}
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
      <BoardImages board={board} drawing={scene} />
      {canRender && (rendering || version) && !trial && (
        <Suspense fallback={<output>{tx('xrReview')}</output>}>
          <RenderPanel
            version={version}
            close={() => {
              showRendering(false)
              if (version) {
                const rest = new URLSearchParams(params)
                rest.delete('render')
                setParams(rest, { replace: true })
              }
            }}
            proof={<BoardProof board={board} zoom={1} />}
          />
        </Suspense>
      )}
      {!trial && !sheet && (
        <div className="cs-board-dock">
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
          {canRender && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => showRendering(true)}
            >
              <Orbit aria-hidden />
              {tx('xrOpen')}
            </Button>
          )}
          <BoardZoom
            zoom={zoom}
            scale={scale}
            reset={() => scene.current?.reset()}
            board={board}
          />
        </div>
      )}
    </div>
  )
}
