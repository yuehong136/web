import { memo } from 'react'
import { ArrowUpLeft, FileSearch, Files, ListChecks } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ChatDraft } from '@/lib/chat/draft-store'
import type { SearchScopeProps } from './search-scope'
import { SearchDraftComposer } from './search-draft-composer'

interface SearchStarterViewProps {
  isSearching: boolean
  prefillVersion: number
  scope?: SearchScopeProps
  unsaved?: boolean
  /** The page's draft; only the composer follows its text. */
  draft: ChatDraft
  onSearch: (query: string) => void
  onStop: () => void
  onPrefill: (query: string) => void
}

const STARTERS = [
  { key: 'summarize', Icon: ListChecks },
  { key: 'locate', Icon: FileSearch },
  { key: 'compare', Icon: Files },
] as const

function SearchStarterView({
  isSearching,
  prefillVersion,
  scope,
  unsaved,
  draft,
  onSearch,
  onStop,
  onPrefill,
}: SearchStarterViewProps) {
  const { t } = useTranslation()
  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center gap-space-xl py-space-xl">
      <div className="flex flex-col items-center gap-space-sm text-center">
        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-pretty text-fg sm:text-3xl">
          {t('searchPage.workspace.starterTitle')}
        </h1>
        <p className="max-w-xl text-sm leading-relaxed text-pretty text-fg-muted sm:text-base">
          {t('searchPage.workspace.starterDescription')}
        </p>
      </div>
      <SearchDraftComposer
        variant="hero"
        draft={draft}
        onSearch={onSearch}
        onStop={onStop}
        isSearching={isSearching}
        prefillVersion={prefillVersion}
        scope={scope}
        unsaved={unsaved}
      />
      <ul className="mx-auto grid w-full grid-cols-1 gap-space-xs sm:grid-cols-3 sm:gap-space-sm">
        {STARTERS.map(({ key, Icon }) => (
          <li key={key} className="min-w-0">
            <button
              type="button"
              onClick={() =>
                onPrefill(t(`searchPage.workspace.starters.${key}.query`))
              }
              className="group flex h-full w-full items-start gap-space-sm rounded-radius-lg p-space-base text-left outline-hidden transition-colors hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-line-focus"
            >
              <Icon
                className="mt-space-2xs size-icon-sm shrink-0 text-fg-muted"
                aria-hidden
              />
              <span className="flex min-w-0 flex-1 flex-col gap-space-2xs">
                <span className="text-sm font-medium text-fg">
                  {t(`searchPage.workspace.starters.${key}.title`)}
                </span>
                <span className="text-xs leading-relaxed text-fg-muted">
                  {t(`searchPage.workspace.starters.${key}.description`)}
                </span>
                <span className="sr-only">
                  {t('searchPage.workspace.starterCta')}
                </span>
              </span>
              <ArrowUpLeft
                aria-hidden
                className="mt-space-2xs size-icon-xs shrink-0 text-fg-subtle group-hover:text-fg"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default memo(SearchStarterView)
