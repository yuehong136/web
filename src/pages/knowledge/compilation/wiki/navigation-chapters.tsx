import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { compilationAPI } from '@/api/knowledge-compilation'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/components/ui/collapsible'
import { Feedback } from '../common'

interface Matches {
  id: string
  doc: string
  names: string[]
}

function ChapterDetails({ id, doc, names }: Matches) {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: compilationKeys.result(id, 'navigation', 'chapters', doc),
    queryFn: ({ signal }) => compilationAPI.structure(id, doc, '', signal),
    retry: false,
    gcTime: 0,
  })
  if (query.isError)
    return <Feedback error={query.error} retry={() => void query.refetch()} />
  if (query.isPending) return <output>{t('knowledge.common.loading')}</output>
  const selected = new Set(names.map((name) => name.trim().toLowerCase()))
  const entries = query.data.templates.flatMap((template) =>
    template.entities
      .filter((row) => selected.has(row.name.trim().toLowerCase()))
      .map((row) => ({ template, row })),
  )
  if (!entries.length)
    return (
      <p className="text-fg-muted">
        {t('knowledge.compilation.navigationConflict')}
      </p>
    )
  return (
    <ul className="space-y-space-xs border-s border-line ps-space-sm">
      {entries.map(({ template, row }) => (
        <li
          key={template.template_id + ':' + (row.id ?? row.name)}
          className="wrap-anywhere"
        >
          <span className="text-xs text-fg-muted">
            {template.template_name}
          </span>
          <p className="font-medium">{row.name}</p>
          <p className="text-fg-muted">{row.description}</p>
        </li>
      ))}
    </ul>
  )
}

export function NavigationChapters(props: Matches) {
  const { t } = useTranslation()
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex items-center gap-space-xs rounded-radius-sm py-space-xs text-start text-sm text-accent-fg focus-ring">
        <ChevronRight
          aria-hidden
          className="size-icon-sm shrink-0 transition-transform group-data-panel-open:rotate-90"
        />
        <span className="wrap-anywhere">
          {t('knowledge.compilation.navigationChapters', {
            names: props.names.join(' · '),
          })}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ChapterDetails {...props} />
      </CollapsibleContent>
    </Collapsible>
  )
}
