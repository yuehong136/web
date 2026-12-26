import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Eye, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePanZoom } from '@/hooks/use-pan-zoom'
import { cn } from '@/lib/utils'
import {
  drawSegment,
  exportMask,
  imagePoint,
  replay,
  type Dimensions,
  type Point,
  type Stroke,
} from './selection'
import { SelectionTools, type SelectionTool } from './selection-tools'
import '@/styles/pan-zoom.css'

type Issue = 'empty' | 'tooLarge' | 'failed' | 'invalid'

/** Free space around the fitted picture, so a stroke can start outside it. */
const PADDING = 16

export function SelectionWorkspace({
  baseUrl,
  maskUrl,
  onConfirm,
  onClose,
  saving,
  setSaving,
}: {
  baseUrl: string
  maskUrl: string | null
  onConfirm: (file: File) => Promise<void>
  onClose: () => void
  saving: boolean
  setSaving: (saving: boolean) => void
}) {
  const { t } = useTranslation()
  const base = useRef<HTMLImageElement>(null)
  const mask = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const stroke = useRef<{ pointerId: number; action: Stroke } | null>(null)
  const submitting = useRef(false)
  const position = useRef<Point | null>(null)
  const [dimensions, setDimensions] = useState<Dimensions>()
  const [tool, setTool] = useState<SelectionTool>('brush')
  const [diameter, setDiameter] = useState(32)
  const [compare, setCompare] = useState(false)
  const [issue, setIssue] = useState<Issue>()
  const [history, setHistory] = useState<(Stroke | 'clear')[]>([])
  const [index, setIndex] = useState(0)
  const {
    viewport,
    content,
    scale,
    fitted,
    maxed,
    zoomIn,
    zoomOut,
    fit,
    reveal,
  } = usePanZoom({
    size: dimensions,
    padding: PADDING,
    drag: tool === 'pan',
    onTakeover: () => {
      if (!stroke.current) return
      stroke.current = null
      if (canvas.current)
        replay(canvas.current, mask.current, history.slice(0, index))
      hideCursor()
    },
  })
  const ready = !!dimensions && issue !== 'invalid'
  const busy = !ready || saving
  const maxDiameter = dimensions
    ? Math.max(4, Math.round(Math.max(dimensions.width, dimensions.height) / 3))
    : 100

  function prepare() {
    const source = base.current
    const initial = mask.current
    if (!source?.complete || (initial && !initial.complete)) return
    const { naturalWidth: width, naturalHeight: height } = source
    if (
      !width ||
      !height ||
      width * height > 8192 ** 2 ||
      (initial &&
        (initial.naturalWidth !== width || initial.naturalHeight !== height))
    ) {
      setIssue('invalid')
      return
    }
    setDiameter(Math.max(2, Math.round(Math.min(width, height) / 14)))
    setDimensions({ width, height })
  }

  const mountCanvas = useCallback((target: HTMLCanvasElement | null) => {
    canvas.current = target
    if (!target) return
    try {
      replay(target, mask.current, [])
    } catch {
      setIssue('invalid')
    }
  }, [])

  function goTo(next: number) {
    if (
      !canvas.current ||
      busy ||
      stroke.current ||
      next < 0 ||
      next > history.length
    )
      return
    replay(canvas.current, mask.current, history.slice(0, next))
    setCompare(false)
    setIndex(next)
    setIssue(undefined)
  }

  function commit(action: Stroke | 'clear') {
    setHistory([...history.slice(0, index), action])
    setIndex(index + 1)
    setIssue(undefined)
    setCompare(false)
  }

  function hideCursor() {
    if (cursor.current) cursor.current.hidden = true
  }

  function showCursor(point: Point) {
    if (!cursor.current || !dimensions) return
    position.current = point
    cursor.current.hidden = false
    cursor.current.style.left = `${(point.x / dimensions.width) * 100}%`
    cursor.current.style.top = `${(point.y / dimensions.height) * 100}%`
  }

  // With the hand tool, Space or two fingers the pointer never gets here:
  // usePanZoom takes it on the way down.
  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (
      busy ||
      stroke.current ||
      tool === 'pan' ||
      event.button !== 0 ||
      !event.isPrimary
    )
      return
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    const point = imagePoint(event, target)
    showCursor(point)
    setCompare(false)
    const action = { tool, diameter, points: [point] }
    stroke.current = { pointerId: event.pointerId, action }
    drawSegment(target, action, 0)
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (busy || tool === 'pan' || !event.isPrimary) return
    const current = stroke.current
    if (current && current.pointerId !== event.pointerId) return
    const point = imagePoint(event, event.currentTarget)
    showCursor(point)
    if (current) {
      current.action.points.push(point)
      drawSegment(
        event.currentTarget,
        current.action,
        current.action.points.length - 1,
      )
    }
  }

  function end(event: PointerEvent<HTMLCanvasElement>) {
    const current = stroke.current
    if (current?.pointerId !== event.pointerId) return
    stroke.current = null
    commit(current.action)
    if (event.pointerType === 'touch') hideCursor()
  }

  function keyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      goTo(index + (event.shiftKey ? 1 : -1))
      return
    }
    if (!dimensions || busy || stroke.current || tool === 'pan') return
    const { width, height } = dimensions
    const point = position.current ?? { x: width / 2, y: height / 2 }
    const step = event.shiftKey ? 1 : Math.max(1, Math.floor(diameter / 2))
    const next = { ...point }
    switch (event.key) {
      case 'ArrowUp':
        next.y -= step
        break
      case 'ArrowRight':
        next.x += step
        break
      case 'ArrowDown':
        next.y += step
        break
      case 'ArrowLeft':
        next.x -= step
        break
      case ' ':
      case 'Enter': {
        const dab = { tool, diameter, points: [point] }
        drawSegment(event.currentTarget, dab, 0)
        commit(dab)
        break
      }
      default:
        return
    }
    event.preventDefault()
    const target = {
      x: Math.min(width - 0.5, Math.max(0.5, next.x)),
      y: Math.min(height - 0.5, Math.max(0.5, next.y)),
    }
    showCursor(target)
    reveal(target, 2 * PADDING)
  }

  async function confirm() {
    if (!canvas.current || busy || stroke.current || submitting.current) return
    submitting.current = true
    setSaving(true)
    try {
      const file = await exportMask(canvas.current)
      if (!canvas.current) return
      if (typeof file === 'string') setIssue(file)
      else {
        await onConfirm(file)
        // Saving can replace initialMaskId and unmount this canvas immediately.
        onClose()
      }
    } catch {
      setIssue('failed')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-64 flex-1 flex-col">
      <SelectionTools
        tool={tool}
        choose={(choice) => {
          setTool(choice)
          setCompare(false)
        }}
        diameter={diameter}
        maxDiameter={maxDiameter}
        setDiameter={setDiameter}
        busy={busy}
        undo={index ? () => goTo(index - 1) : undefined}
        redo={index < history.length ? () => goTo(index + 1) : undefined}
        clear={
          index || maskUrl
            ? () => {
                if (canvas.current && !stroke.current) {
                  replay(canvas.current, null, [])
                  commit('clear')
                }
              }
            : undefined
        }
      />
      <div ref={viewport} className="pan-zoom min-h-28 flex-1 bg-fill-muted">
        <div
          ref={content}
          hidden={!dimensions}
          className="pan-zoom-content overflow-hidden shadow-elevation-low"
        >
          <img
            ref={base}
            src={baseUrl}
            className="absolute inset-0 size-full"
            alt=""
            draggable={false}
            onLoad={prepare}
            onError={() => setIssue('invalid')}
          />
          {maskUrl && (
            <img
              ref={mask}
              src={maskUrl}
              hidden
              alt=""
              onLoad={prepare}
              onError={() => setIssue('invalid')}
            />
          )}
          {dimensions && (
            <canvas
              ref={mountCanvas}
              width={dimensions.width}
              height={dimensions.height}
              className={cn(
                'absolute inset-0 size-full touch-none text-accent-solid outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-line-focus',
                compare ? 'opacity-0' : 'opacity-60',
                tool !== 'pan' && 'cursor-crosshair',
              )}
              tabIndex={0}
              aria-label={t('common.imageEditor.canvas')}
              aria-description={t('common.imageEditor.keys')}
              onPointerDown={start}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
              onLostPointerCapture={end}
              onPointerLeave={hideCursor}
              onFocus={() => {
                if (!stroke.current)
                  showCursor(
                    position.current ?? {
                      x: dimensions.width / 2,
                      y: dimensions.height / 2,
                    },
                  )
              }}
              onBlur={hideCursor}
              onKeyDown={keyDown}
            />
          )}
          {dimensions && tool !== 'pan' && (
            <div
              ref={cursor}
              hidden
              className="pointer-events-none absolute aspect-square -translate-1/2 rounded-full border border-surface ring-1 ring-fg"
              style={{ width: `${(100 * diameter) / dimensions.width}%` }}
            />
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-space-xs border-t border-line px-space-md py-space-sm">
        <div className="flex items-center gap-space-xs">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.documentImage.zoomOut')}
            disabled={busy || fitted}
            onClick={zoomOut}
          >
            <ZoomOut />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="tabular-nums"
            title={t('common.imageEditor.fit')}
            aria-label={t('common.imageEditor.fit')}
            disabled={busy}
            onClick={fit}
          >
            {Math.round(scale * 100)}%
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.documentImage.zoomIn')}
            disabled={busy || maxed}
            onClick={zoomIn}
          >
            <ZoomIn />
          </Button>
          <Button
            type="button"
            variant={compare ? 'secondary' : 'ghost'}
            size="icon"
            aria-label={t('common.imageEditor.original')}
            title={t('common.imageEditor.original')}
            aria-pressed={compare}
            disabled={busy}
            onClick={() => setCompare(!compare)}
          >
            <Eye />
          </Button>
          <span className="hidden text-xs text-fg-muted sm:inline">
            {t('common.imageEditor.gestures')}
          </span>
        </div>
        {issue && (
          <p role="alert" className="max-w-sm text-sm text-danger-fg">
            {t(`common.imageEditor.${issue}`)}
          </p>
        )}
        <Button
          type="button"
          loading={saving}
          disabled={busy}
          onClick={confirm}
          leftIcon={<Check />}
        >
          {t('common.imageEditor.confirm')}
        </Button>
      </div>
    </div>
  )
}
