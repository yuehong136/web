import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  SelectWithSearch,
  type SelectWithSearchProps,
} from '@/components/ui/select-with-search'
import type { useBuiltinParsers } from '@/hooks/use-builtin-parsers'

type Props = Pick<
  SelectWithSearchProps,
  'id' | 'aria-describedby' | 'aria-invalid'
> & {
  catalog: ReturnType<typeof useBuiltinParsers>
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  requiredMethod?: string
}

export function BuiltinParserSelect({
  catalog,
  value,
  onChange,
  disabled,
  requiredMethod,
  ...control
}: Props) {
  const { t } = useTranslation()
  const prefix = 'knowledge.documents.chunkMethodModal.'
  const empty = !catalog.options.length
  return (
    <div className="space-y-space-xs">
      <SelectWithSearch
        {...control}
        ariaLabel={t('knowledge.settings.fields.chunkMethod')}
        value={value}
        onChange={onChange}
        options={catalog.options}
        disabled={disabled || empty}
        fallbackLabel={catalog.loading ? undefined : value}
        placeholder={
          catalog.loading
            ? t('common.loading')
            : t(`${prefix}parserPlaceholder`)
        }
        emptyText={t(`${prefix}parserEmpty`)}
      />
      {!catalog.loading && (catalog.failed || empty) ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-space-xs text-xs text-danger-fg"
        >
          {t(
            catalog.failed ? `${prefix}methodsFailed` : `${prefix}parserEmpty`,
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={catalog.retry}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : !catalog.loading && value && !catalog.available(value) ? (
        <p className="text-xs text-fg-muted">
          {t(`${prefix}methodUnavailable`, { method: value })}
        </p>
      ) : null}
      {requiredMethod && (
        <p className="text-xs text-fg-muted">
          {t(`${prefix}sourceParserHint`)}
        </p>
      )}
    </div>
  )
}
