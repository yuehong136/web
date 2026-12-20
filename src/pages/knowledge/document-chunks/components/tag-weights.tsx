import { Plus, Trash2 } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Input } from '@/components/ui'
import type { TagWeightFields } from '../use-tag-weights'

export function TagWeights({ rows, change, valid }: TagWeightFields) {
  const id = useId()
  const { t } = useTranslation()
  const tag = t('knowledge.chunks.edit.weightName')
  const weight = t('knowledge.chunks.edit.tagWeight')
  return (
    <div className="space-y-space-sm">
      {rows.map((row, i) => (
        <div key={i} className="flex items-end gap-space-sm">
          <label
            htmlFor={`${id}-tag-${i}`}
            className="min-w-0 flex-1 text-xs text-fg-muted"
          >
            {tag}
            <Input
              id={`${id}-tag-${i}`}
              value={row.name}
              onChange={(e) =>
                change(
                  rows.map((r, n) =>
                    n === i ? { ...r, name: e.target.value } : r,
                  ),
                )
              }
            />
          </label>
          <label
            htmlFor={`${id}-weight-${i}`}
            className="w-24 text-xs text-fg-muted"
          >
            {weight}
            <Input
              id={`${id}-weight-${i}`}
              type="number"
              step="any"
              min={Number.MIN_VALUE}
              value={row.weight}
              onChange={(e) =>
                change(
                  rows.map((r, n) =>
                    n === i ? { ...r, weight: e.target.value } : r,
                  ),
                )
              }
            />
          </label>
          <Button
            type="button"
            variant="ghost"
            aria-label={t('common.remove') + ' ' + (row.name || tag)}
            onClick={() => change(rows.filter((_, n) => n !== i))}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      {!valid && (
        <p role="alert" className="text-xs text-danger-fg">
          {t('knowledge.chunks.edit.weightError')}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        onClick={() => change([...rows, { name: '', weight: '1' }])}
      >
        <Plus className="size-4" />
        {t('knowledge.chunks.edit.addWeight')}
      </Button>
    </div>
  )
}
