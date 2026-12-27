import { useTranslation } from 'react-i18next'
import { delimiterTokens } from './delimiter-tokens'

export function DelimiterPreview({ value }: { value?: string }) {
  const { t } = useTranslation()
  const tokens = delimiterTokens(value)
  const title = t('knowledge.settings.fields.delimiterPreview')
  return (
    <output
      aria-label={title}
      aria-atomic="true"
      className="flex min-w-0 flex-wrap items-center gap-space-xs text-xs text-fg-muted"
    >
      {tokens.length ? (
        <>
          <span className="mr-space-2xs">
            {title} ({tokens.length})
          </span>
          {tokens.map(({ raw, display }) => (
            <code
              key={raw}
              dir="auto"
              title={JSON.stringify(raw)}
              className="max-w-full rounded-radius-sm border border-line-subtle bg-surface px-space-xs py-space-2xs font-mono [overflow-wrap:anywhere] text-fg"
            >
              {display}
            </code>
          ))}
        </>
      ) : (
        t('knowledge.settings.fields.delimiterPreviewEmpty')
      )}
    </output>
  )
}
