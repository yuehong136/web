import { useTranslation } from 'react-i18next'
import { Brush, Eraser, Hand, Redo2, Trash2, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormSlider } from '@/components/ui/slider'

const TOOLS = { brush: Brush, erase: Eraser, pan: Hand }
export type SelectionTool = keyof typeof TOOLS

export function SelectionTools({
  tool,
  choose,
  diameter,
  maxDiameter,
  setDiameter,
  busy,
  undo,
  redo,
  clear,
}: {
  tool: SelectionTool
  choose: (tool: SelectionTool) => void
  diameter: number
  maxDiameter: number
  setDiameter: (diameter: number) => void
  busy: boolean
  /** Absent when there is nothing to do. */
  undo?: () => void
  redo?: () => void
  clear?: () => void
}) {
  const { t } = useTranslation()
  const history = [
    { icon: Undo2, label: t('common.imageEditor.undo'), run: undo },
    { icon: Redo2, label: t('common.imageEditor.redo'), run: redo },
    { icon: Trash2, label: t('common.imageEditor.clear'), run: clear },
  ]
  return (
    <div className="flex flex-wrap items-center justify-between gap-space-sm border-y border-line px-space-md py-space-sm">
      <div className="flex items-center gap-space-xs">
        {(Object.keys(TOOLS) as SelectionTool[]).map((choice) => {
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
              onClick={() => choose(choice)}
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
        {history.map(({ icon: Icon, label, run }) => (
          <Button
            key={label}
            type="button"
            variant="ghost"
            size="icon"
            disabled={busy || !run}
            title={label}
            aria-label={label}
            onClick={run}
          >
            <Icon />
          </Button>
        ))}
      </div>
    </div>
  )
}
