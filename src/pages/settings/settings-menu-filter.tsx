import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import type { NavigationFilter } from '@/components/patterns/context-rail'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { matchesQuery } from '@/lib/commands/match'
import { cn } from '@/lib/utils'

/**
 * Narrows the settings menu to the pages a name or a keyword fits. Enter
 * opens the first one; that, Escape and the clear button show the whole menu
 * again, while following a link keeps the matches at hand.
 */
export const SettingsMenuFilter: NavigationFilter = ({
  groups,
  children,
  touch,
  onNavigate,
}) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const shown = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        matchesQuery(`${item.title} ${item.keywords ?? ''}`, query),
      ),
    }))
    .filter((group) => group.items.length > 0)
  const openFirst = () => {
    const first = shown[0]?.items[0]
    if (!first || !query.trim()) return
    first.onSelect?.()
    navigate(first.href)
    onNavigate?.()
    setQuery('')
  }
  return (
    <>
      <div className="shrink-0 px-space-sm pt-space-sm">
        <Input
          ref={field}
          type="search"
          inputSize="sm"
          className={touch ? 'min-h-11' : undefined}
          leftIcon={<Search className="size-icon-sm" aria-hidden="true" />}
          rightIcon={
            query ? (
              <Button
                variant="ghost"
                size="icon-sm"
                className="-mr-1"
                aria-label={t('common.clear')}
                onClick={() => {
                  setQuery('')
                  field.current?.focus()
                }}
              >
                <X aria-hidden="true" />
              </Button>
            ) : null
          }
          aria-label={t('settings.filter.label')}
          placeholder={t('settings.filter.label')}
          autoComplete="off"
          enterKeyHint="go"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Enter') openFirst()
            // Only an empty field leaves Escape to the sheet around the menu.
            if (event.key === 'Escape' && query) {
              event.preventDefault()
              event.stopPropagation()
              setQuery('')
            }
          }}
        />
      </div>
      <output
        className={cn(
          'px-space-md text-sm text-fg-subtle',
          shown.length === 0 && 'py-space-base',
        )}
      >
        {shown.length === 0 ? t('settings.filter.empty') : null}
      </output>
      {shown.length > 0 && children(shown)}
    </>
  )
}
