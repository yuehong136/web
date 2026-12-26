import { useTranslation } from 'react-i18next'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function SearchResultSize({
  size,
  total,
  onChange,
  disabled,
}: {
  size: number
  /** Everything the search matched, when known. */
  total?: number
  onChange: (value: number) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-space-xs">
      <span className="text-xs text-fg-muted">
        {t('searchPage.workspace.topResults')}
      </span>
      <Select
        value={String(size)}
        onValueChange={(value) => onChange(Number(value))}
        disabled={disabled}
      >
        <SelectTrigger
          aria-label={t('searchPage.workspace.topResults')}
          className="w-20"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {[10, 20, 50, 100].map((count) => (
            <SelectItem key={count} value={String(count)}>
              {count}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {total !== undefined && (
        <span className="text-xs text-fg-muted">
          {t('searchPage.workspace.matchTotal', { count: total })}
        </span>
      )}
    </div>
  )
}
