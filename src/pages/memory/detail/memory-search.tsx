import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

/** Finds memories by what they mean; Enter opens the answers. */
export function MemorySearch({
  onSearch,
}: {
  onSearch: (text: string) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [text, setText] = useState('')
  return (
    <form
      role="search"
      className="relative min-w-0 flex-1 sm:max-w-64"
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) onSearch(text.trim())
      }}
    >
      <Input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={t('memory.workspace.searchContent')}
        aria-describedby={`${id}-hint`}
        placeholder={t('memory.workspace.searchContent')}
        className="h-8 pl-space-2xl"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-space-sm size-icon-sm -translate-y-1/2 text-fg-subtle"
      />
      <span id={`${id}-hint`} className="sr-only">
        {t('memory.workspace.searchHint')}
      </span>
    </form>
  )
}
