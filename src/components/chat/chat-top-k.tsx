import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'

export function ChatTopK({
  value,
  onChange,
}: {
  value: number
  onChange: (next: number) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const legacy = !Number.isInteger(value) || value < 1 || value > 2048
  return (
    <div className="space-y-space-sm">
      <div className="flex items-center justify-between gap-space-sm">
        <Label htmlFor={id}>{t('chat.settings.topK')}</Label>
        <Input
          id={id}
          className="h-8 w-24 shrink-0 tabular-nums"
          type="number"
          min={1}
          max={2048}
          step={1}
          value={value}
          aria-describedby={id + '-hint'}
          onChange={(event) => {
            const next = event.target.valueAsNumber
            if (Number.isInteger(next) && next >= 1 && next <= 2048)
              onChange(next)
          }}
        />
      </div>
      <Slider
        min={1}
        max={2048}
        step={1}
        aria-label={t('chat.settings.topK')}
        value={[legacy ? 1024 : value]}
        onValueChange={([next]) => onChange(next)}
      />
      <p id={id + '-hint'} className="text-xs leading-relaxed text-fg-muted">
        {legacy
          ? t('chat.settings.topKLegacy', { value })
          : t('chat.settings.topKTip')}
      </p>
    </div>
  )
}
