import { ChevronDown, Database } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { PromptInputButton } from '@/components/patterns/chat/prompt-input'

export interface SearchScopeProps {
  ids: readonly string[]
  names?: ReadonlyMap<string, string>
  onSettings?: () => void
}

/** The app's saved knowledge bases, or the snapshot used by one round.
 * Unknown names never turn into raw ids or make a partial scope look complete.
 */
export const SearchScope = memo(function SearchScope({
  ids,
  names,
  onSettings,
}: SearchScopeProps) {
  const { t } = useTranslation()
  const known = ids.map((id) => names?.get(id)).filter(Boolean)
  const count = t('searchPage.card.knowledgeBases', { count: ids.length })
  const description = ids.length
    ? known.length === ids.length
      ? known.join(' · ')
      : [count, ...known].join(' · ')
    : t('searchPage.workspace.chooseScope')
  const text = (
    <>
      <Database aria-hidden className="size-icon-xs shrink-0" />
      <span className="truncate">{description}</span>
    </>
  )
  if (!onSettings) {
    return ids.length ? (
      <span
        className="inline-flex min-w-0 items-center gap-space-xs text-fg-muted"
        title={description}
      >
        <span className="sr-only">{t('searchPage.workspace.roundScope')}</span>
        {text}
      </span>
    ) : null
  }
  return (
    <PromptInputButton
      className="min-w-0 shrink px-space-sm"
      title={description}
      aria-haspopup="dialog"
      onClick={onSettings}
    >
      <span className="sr-only">{t('searchPage.workspace.savedScope')}</span>
      {text}
      <ChevronDown aria-hidden />
    </PromptInputButton>
  )
})
