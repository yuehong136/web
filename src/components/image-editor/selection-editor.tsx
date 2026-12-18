import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  Brush,
  Check,
  Eraser,
  Eye,
  Hand,
  Redo2,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { FormSlider } from '@/components/ui/slider'
import { useDocumentImage } from '@/hooks/use-document-image'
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

interface SelectionEditorProps {
  fileId: string
  initialMaskId?: string
  onConfirm: (file: File) => Promise<void>
  onClose: () => void
}

export function SelectionEditor({
  fileId,
  initialMaskId,
  onConfirm,
  onClose,
}: SelectionEditorProps) {
  const { t } = useTranslation()
  const image = useDocumentImage({ kind: 'runtime', fileId })
  const mask = useDocumentImage(
    initialMaskId ? { kind: 'runtime', fileId: initialMaskId } : null,
  )
  const [saving, setSaving] = useState(false)

  return (
    <ModalRoot
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <ModalContent className="flex h-[min(90dvh,54rem)] max-w-5xl flex-col max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none">
        <header className="flex items-start justify-between gap-space-sm px-space-lg py-space-md">
          <div>
            <ModalTitle className="text-base font-semibold">
              {t('common.imageEditor.title')}
            </ModalTitle>
            <ModalDescription className="mt-space-xs text-sm text-fg-muted">
              {t('common.imageEditor.hint')}
            </ModalDescription>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={saving}
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X />
          </Button>
        </header>
        {image.objectUrl && (!initialMaskId || mask.objectUrl) ? (
          <Workspace
            key={image.objectUrl + mask.objectUrl}
            baseUrl={image.objectUrl}
            maskUrl={mask.objectUrl}
            onConfirm={onConfirm}
            onClose={onClose}
            saving={saving}
            setSaving={setSaving}
          />
        ) : (
          <output className="flex flex-1 items-center justify-center gap-space-md text-sm text-fg-muted">
            {image.isLoading || mask.isLoading ? (
              t('common.documentImage.loading')
            ) : (
              <>
                {t('common.documentImage.unavailable')}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!image.objectUrl) image.retry()
                    if (initialMaskId && !mask.objectUrl) mask.retry()
                  }}
                >
                  {t('common.retry')}
                </Button>
              </>
            )}
          </output>
        )}
      </ModalContent>
    </ModalRoot>
  )
}

type Drag = {
  pointerId: number
  action: Stroke | { tool: 'pan'; left: number; top: number }
}

const MAX_ZOOM = 4
const TOOLS = { brush: Brush, erase: Eraser, pan: Hand }
type Tool = keyof typeof TOOLS
type Issue = 'empty' | 'tooLarge' | 'failed' | 'invalid'

function Workspace({
  baseUrl,
  maskUrl,
  onConfirm,
  onClose,
  saving,
  setSaving,
}: Pick<SelectionEditorProps, 'onClose' | 'onConfirm'> & {
  baseUrl: string
  maskUrl: string | null
  saving: boolean
  setSaving: (saving: boolean) => void
}) {
  const { t } = useTranslation()
  const base = useRef<HTMLImageElement>(null)
  const mask = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const submitting = useRef(false)
  const position = useRef<Point | null>(null)
  const [dimensions, setDimensions] = useState<Dimensions>()
  const [tool, setTool] = useState<Tool>('brush')
  const [diameter, setDiameter] = useState(32)
  const [zoom, setZoom] = useState(1)
  const [compare, setCompare] = useState(false)
  const [issue, setIssue] = useState<Issue>()
  const [history, setHistory] = useState<(Stroke | 'clear')[]>([])
  const [index, setIndex] = useState(0)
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
      drag.current ||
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

  function showCursor(point: Point) {
    if (!cursor.current || !dimensions) return
    position.current = point
    cursor.current.hidden = false
    cursor.current.style.left = `${(point.x / dimensions.width) * 100}%`
    cursor.current.style.top = `${(point.y / dimensions.height) * 100}%`
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (
      busy ||
      drag.current ||
      event.button !== 0 ||
      !event.isPrimary ||
      !viewport.current
    )
      return
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    if (tool === 'pan') {
      drag.current = {
        pointerId: event.pointerId,
        action: {
          tool,
          left: viewport.current.scrollLeft + event.clientX,
          top: viewport.current.scrollTop + event.clientY,
        },
      }
    } else {
      const point = imagePoint(event, target)
      showCursor(point)
      setCompare(false)
      const action = { tool, diameter, points: [point] }
      drag.current = { pointerId: event.pointerId, action }
      drawSegment(target, action, 0)
    }
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (busy || !event.isPrimary || !viewport.current) return
    const current = drag.current
    if (current && current.pointerId !== event.pointerId) return
    if (current?.action.tool === 'pan') {
      viewport.current.scrollLeft = current.action.left - event.clientX
      viewport.current.scrollTop = current.action.top - event.clientY
    } else {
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
  }

  function end(event: PointerEvent<HTMLCanvasElement>) {
    const current = drag.current
    if (current?.pointerId !== event.pointerId) return
    drag.current = null
    if (current.action.tool !== 'pan') commit(current.action)
    if (cursor.current && event.pointerType === 'touch')
      cursor.current.hidden = true
  }

  function keyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      goTo(index + (event.shiftKey ? 1 : -1))
      return
    }
    if (!dimensions || busy || drag.current || tool === 'pan') return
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
        const stroke = { tool, diameter, points: [point] }
        drawSegment(event.currentTarget, stroke, 0)
        commit(stroke)
        break
      }
      default:
        return
    }
    event.preventDefault()
    showCursor({
      x: Math.min(width - 0.5, Math.max(0.5, next.x)),
      y: Math.min(height - 0.5, Math.max(0.5, next.y)),
    })
    cursor.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  async function confirm() {
    if (!canvas.current || busy || drag.current || submitting.current) return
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
      <div className="flex flex-wrap items-center justify-between gap-space-sm border-y border-line px-space-md py-space-sm">
        <div className="flex items-center gap-space-xs">
          {(Object.keys(TOOLS) as Tool[]).map((choice) => {
            const Icon = TOOLS[choice]
            const label = t(`common.imageEditor.${choice}`)
            return (
              <Button
                key={choice}
                type="button"
                variant={choice === tool ? 'default' : 'ghost'}
                aria-pressed={choice === tool}
                aria-label={label}
                title={label}
                disabled={busy}
                onClick={() => {
                  setTool(choice)
                  setCompare(false)
                }}
              >
                <Icon />
                <span className="hidden sm:inline">{label}</span>
              </Button>
            )
          })}
        </div>
        <div className="flex min-w-36 flex-1 items-center gap-space-md px-space-sm max-sm:order-last sm:max-w-64">
          <FormSlider
            min={2}
            max={maxDiameter}
            value={diameter}
            onChange={setDiameter}
            aria-label={t('common.imageEditor.diameter')}
            disabled={busy || tool === 'pan'}
          />
          <span className="w-16 shrink-0 text-right text-xs text-fg-muted tabular-nums">
            {t('common.imageEditor.pixels', { size: diameter })}
          </span>
        </div>
        <div className="flex items-center gap-space-xs">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={busy || !index}
            title={t('common.imageEditor.undo')}
            aria-label={t('common.imageEditor.undo')}
            onClick={() => goTo(index - 1)}
          >
            <Undo2 />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={busy || index >= history.length}
            title={t('common.imageEditor.redo')}
            aria-label={t('common.imageEditor.redo')}
            onClick={() => goTo(index + 1)}
          >
            <Redo2 />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={busy || (!index && !maskUrl)}
            title={t('common.imageEditor.clear')}
            aria-label={t('common.imageEditor.clear')}
            onClick={() => {
              if (canvas.current && !drag.current) {
                replay(canvas.current, null, [])
                commit('clear')
              }
            }}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <div
        ref={viewport}
        className="[container-type:size] min-h-28 flex-1 overflow-auto overscroll-contain bg-fill-muted"
      >
        <div className="flex min-h-full min-w-full p-space-md">
          <div
            className="relative m-auto shrink-0 overflow-hidden shadow-elevation-low select-none"
            style={
              dimensions
                ? {
                    width: `calc(min(100cqw - 2 * var(--space-md), (100cqh - 2 * var(--space-md)) * ${dimensions.width / dimensions.height}) * ${zoom})`,
                    aspectRatio: `${dimensions.width} / ${dimensions.height}`,
                  }
                : { width: 0, height: 0 }
            }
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
                  tool === 'pan'
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-crosshair',
                )}
                tabIndex={0}
                aria-label={t('common.imageEditor.canvas')}
                aria-description={t('common.imageEditor.keys')}
                onPointerDown={start}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                onLostPointerCapture={end}
                onPointerLeave={() => {
                  if (cursor.current) cursor.current.hidden = true
                }}
                onFocus={() => {
                  if (!drag.current)
                    showCursor(
                      position.current ?? {
                        x: dimensions.width / 2,
                        y: dimensions.height / 2,
                      },
                    )
                }}
                onBlur={() => {
                  if (cursor.current) cursor.current.hidden = true
                }}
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
      </div>
      <div className="flex flex-wrap items-center justify-between gap-space-xs border-t border-line px-space-md py-space-sm">
        <div className="flex items-center gap-space-xs">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.documentImage.zoomOut')}
            disabled={busy || zoom <= 1}
            onClick={() => setZoom(zoom - 0.5)}
          >
            <ZoomOut />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title={t('common.imageEditor.fit')}
            aria-label={t('common.imageEditor.fit')}
            disabled={busy}
            onClick={() => setZoom(1)}
          >
            {zoom * 100}%
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('common.documentImage.zoomIn')}
            disabled={busy || zoom >= MAX_ZOOM}
            onClick={() => setZoom(zoom + 0.5)}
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
