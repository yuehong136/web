import { useEffect, useRef, useState } from 'react'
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
import { Markup } from './edit-overlay'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { useDocumentImage } from '@/hooks/use-document-image'
import { editNs as k, supportsTool, tools } from '@/pages/images/edit-geometry'
import type { Marks } from '@/pages/images/use-edit-marks'
import { ns } from '@/pages/images/work-feedback'

const icons = {
  pin: CircleDot,
  brush: Brush,
  box: SquareDashed,
  arrow: ArrowUpRight,
  erase: Eraser,
}
type Size = { width: number; height: number }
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

function Surface({ m, file }: { m: Marks; file: string }) {
  const { t } = useTranslation()
  const host = useRef<HTMLDivElement>(null)
  const [space, measure] = useState<Size>({ width: 0, height: 0 })
  const [size, loaded] = useState<Size>()
  const [broken, setBroken] = useState(false)
  const image = useDocumentImage({ kind: 'runtime', fileId: file })
  useEffect(() => {
    const node = host.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) =>
      measure({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const scale = size
    ? Math.min(space.width / size.width, space.height / size.height) * m.zoom
    : 0
  const width = size ? size.width * scale : 0
  return (
    <div className="edit-viewport" ref={host}>
      {!image.objectUrl ? (
        <DocumentImageFeedback image={image} />
      ) : broken ? (
        <p role="alert">{t('common.documentImage.unavailable')}</p>
      ) : (
        <div
          className="edit-paper"
          style={{ width, height: size ? size.height * scale : 0 }}
        >
          <img
            src={image.objectUrl}
            alt={t(k + 'source')}
            draggable={false}
            onLoad={(e) =>
              loaded({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              })
            }
            onError={() => setBroken(true)}
          />
          {size && width > 0 && <Markup m={m} size={size} display={width} />}
        </div>
      )}
    </div>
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
      <Surface m={m} file={file} key={file} />
      <div className="edit-status">
        <p>{t(k + hint)}</p>
        <div className="edit-row">
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(k + 'less')}
            disabled={m.zoom <= 1}
            onClick={() => m.setZoom(Math.max(1, m.zoom - 0.5))}
          >
            <Minus />
          </Button>
          <span className="tabular-nums">{Math.round(m.zoom * 100) + '%'}</span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(k + 'more')}
            disabled={m.zoom >= 4}
            onClick={() => m.setZoom(Math.min(4, m.zoom + 0.5))}
          >
            <Plus />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(ns + 'fit')}
            title={t(ns + 'fit')}
            onClick={() => m.setZoom(1)}
          >
            <Maximize />
          </Button>
        </div>
      </div>
    </div>
  )
}
