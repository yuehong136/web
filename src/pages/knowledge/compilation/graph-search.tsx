import { useState } from 'react'
import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectWithSearch } from '@/components/ui/select-with-search'

const initial = { draft: '', keywords: '', node: '', title: '', limit: '128' }

export function useGraphSearch(scope: string) {
  const [state, update] = useState({ ...initial, scope })
  // Reset synchronously so the next query cannot reuse the previous document's keywords.
  if (state.scope !== scope) update({ ...initial, scope })
  const value = state.scope === scope ? state : { ...initial, scope }
  return {
    ...value,
    edit: (draft: string) => update({ ...value, draft }),
    search: () =>
      update({ ...value, keywords: value.draft.trim(), node: '', title: '' }),
    clear: () => update({ ...initial, scope, limit: value.limit }),
    focus: (node: string, title: string) => update({ ...value, node, title }),
    resize: (limit: string) => update({ ...value, limit }),
  }
}

export function GraphSearch({
  filter,
  wiki = false,
}: {
  filter: ReturnType<typeof useGraphSearch>
  wiki?: boolean
}) {
  const { t } = useTranslation()
  return (
    <form
      role="search"
      aria-label={t('knowledge.compilation.graphSearch')}
      className="flex min-w-0 flex-wrap items-center gap-space-sm"
      onSubmit={(event) => {
        event.preventDefault()
        filter.search()
      }}
    >
      <div className="flex min-w-0 flex-1 basis-52 items-center gap-space-xs">
        <Input
          type="search"
          className="min-w-0"
          aria-label={t('knowledge.compilation.graphKeyword')}
          placeholder={t('knowledge.compilation.graphKeyword')}
          value={filter.draft}
          onChange={(event) => filter.edit(event.target.value)}
        />
        <Button
          type="submit"
          size="icon-sm"
          variant="outline"
          aria-label={t('knowledge.compilation.graphSearch')}
        >
          <Search aria-hidden />
        </Button>
      </div>
      {wiki && (
        <div className="flex items-center gap-space-xs text-sm text-fg-muted">
          <span>{t('knowledge.compilation.graphLimit')}</span>
          <div className="w-24">
            <SelectWithSearch
              ariaLabel={t('knowledge.compilation.graphLimit')}
              value={filter.limit}
              onChange={filter.resize}
              options={['64', '128', '256', '512', '1024'].map((value) => ({
                value,
                label: value,
              }))}
            />
          </div>
        </div>
      )}
      {(filter.node || filter.keywords) && (
        <>
          <output
            className="max-w-52 truncate text-sm text-fg-muted"
            title={filter.title || filter.keywords}
          >
            {filter.title || filter.keywords}
          </output>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={filter.clear}
          >
            {t('knowledge.compilation.graphOverview')}
          </Button>
        </>
      )}
    </form>
  )
}
