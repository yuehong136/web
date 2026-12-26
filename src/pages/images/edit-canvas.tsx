import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowUpRight,
  Brush,
  CircleDot,
  Eraser,
  Eye,
  EyeOff,
  Maximize,
  Minus,
  Plus,
  Redo2,
  SquareDashed,
  Undo2,
  Trash2,
} from 'lucide-react'
import { GRID } from '@/api/image-edits'
import { Markup } from './edit-overlay'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { useDocumentImage } from '@/hooks/use-document-image'
import { usePanZoom } from '@/hooks/use-pan-zoom'
import type { Size } from '@/lib/pan-zoom'
import { editNs as k, supportsTool, tools } from '@/pages/images/edit-geometry'
import type { Marks } from '@/pages/images/use-edit-marks'
import { ns } from '@/pages/images/work-feedback'
import '@/styles/pan-zoom.css'

const icons = {
  pin: CircleDot,
  brush: Brush,
  box: SquareDashed,
  arrow: ArrowUpRight,
  erase: Eraser,
}
function Toolbar({ m }: { m: Marks }) {
  const { t } = useTranslation()
  const ink = m.current === 'brush' || m.current === 'erase'
  const actions = [
    {
      icon: Undo2,
      label: ns + 'undo',
      run: () => m.undo(),
      disabled: m.locked || !m.history.past.length,
    },
    {
      icon: Redo2,
      label: ns + 'redo',
      run: () => m.undo(true),
      disabled: m.locked || !m.history.future.length,
    },
    {
      icon: m.hidden ? EyeOff : Eye,
      label: k + (m.hidden ? 'show' : 'hide'),
      run: () => m.hide(!m.hidden),
    },
    {
      icon: Trash2,
      label: k + 'clear',
      run: m.clear,
      disabled: m.locked || !m.task.marks.length,
    },
  ]
  return (
    <div className="edit-tools">
      <fieldset className="edit-row" aria-label={t(k + 'tools')}>
        {tools
          .filter((tool) => supportsTool(m.task.mode, tool))
          .map((tool) => {
            const Icon = icons[tool]
            const label = t(k + 'tool.' + tool)
            return (
              <Button
                key={tool}
                type="button"
                size="icon-sm"
                disabled={m.locked}
                aria-pressed={m.current === tool}
                title={label}
                aria-label={label}
                onClick={() => m.tool(tool)}
                variant={m.current === tool ? 'secondary' : 'ghost'}
              >
                <Icon />
              </Button>
            )
          })}
      </fieldset>
      <div className="edit-row">
        {actions.map(({ icon: Icon, label, run, disabled }) => (
          <Button
            key={label}
            size="icon-sm"
            type="button"
            variant="ghost"
            disabled={disabled}
            aria-label={t(label)}
            title={t(label)}
            onClick={run}
          >
            <Icon />
          </Button>
        ))}
      </div>
      {ink && (
        <div className="edit-width">
          <Slider
            value={[m.width]}
            min={50}
            max={4000}
            step={50}
            aria-label={t(k + 'width')}
            disabled={m.locked}
            aria-valuetext={m.width / 100 + '%'}
            onValueChange={([value]) => m.setWidth(value)}
          />
          <span>{m.width / 100 + '%'}</span>
        </div>
      )}
    </div>
  )
}

function Surface({ m, file, hint }: { m: Marks; file: string; hint: string }) {
  const { t } = useTranslation()
  const [size, setSize] = useState<Size>()
  const [broken, setBroken] = useState(false)
  const image = useDocumentImage({ kind: 'runtime', fileId: file })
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
  } = usePanZoom({ size, padding: 16 })
  // Follow the current mark when it is chosen in the list or moved by key.
  const mark = m.hidden ? undefined : m.task.marks[m.index]?.points[0]
  const x = size && mark && (mark.x * size.width) / GRID
  const y = size && mark && (mark.y * size.height) / GRID
  useEffect(() => {
    if (x !== undefined && y !== undefined) reveal({ x, y })
  }, [x, y, m.index, reveal])
  return (
    <>
      <div className="edit-viewport pan-zoom" ref={viewport}>
        {!image.objectUrl ? (
          <DocumentImageFeedback image={image} />
        ) : broken ? (
          <p role="alert">{t('common.documentImage.unavailable')}</p>
        ) : (
          <div className="edit-paper pan-zoom-content" ref={content}>
            <img
              src={image.objectUrl}
              alt={t(k + 'source')}
              draggable={false}
              onLoad={(e) =>
                setSize({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                })
              }
              onError={() => setBroken(true)}
            />
            {size && scale > 0 && (
              <Markup m={m} size={size} display={size.width * scale} />
            )}
          </div>
        )}
      </div>
      <div className="edit-status">
        <p>
          {hint} {t('common.imageEditor.gestures')}
        </p>
        <div className="edit-row">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(k + 'less')}
            disabled={fitted}
            onClick={zoomOut}
          >
            <Minus />
          </Button>
          <span className="tabular-nums">{Math.round(scale * 100) + '%'}</span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(k + 'more')}
            disabled={maxed}
            onClick={zoomIn}
          >
            <Plus />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(ns + 'fit')}
            title={t(ns + 'fit')}
            onClick={fit}
          >
            <Maximize />
          </Button>
        </div>
      </div>
    </>
  )
}

export function EditCanvas({ m, file }: { m: Marks; file: string }) {
  const { t } = useTranslation()
  const hint = !m.capacity
    ? 'limit'
    : m.hidden
      ? 'hidden'
      : m.task.mode === 'strict'
        ? 'strictHelp'
        : 'hint.' + m.current
  return (
    <div className="edit-stage">
      <Toolbar m={m} />
      <Surface m={m} file={file} hint={t(k + hint)} key={file} />
    </div>
  )
}
