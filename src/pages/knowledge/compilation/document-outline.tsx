import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  compilationAPI,
  type CompilationNavigation,
} from '@/api/knowledge-compilation'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { ROUTES } from '@/constants'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { Feedback } from './common'

type Branch = {
  children: Map<string, Branch>
  documents: CompilationNavigation['documents']
  summary: string
}

function buildOutline({ clusters, documents }: CompilationNavigation) {
  const root: Branch = { children: new Map(), documents: [], summary: '' }
  const byName = new Map<string, Branch>([['root', root]])
  // Attach parents first. A stale or missing parent must not hide its sources.
  for (const item of [...clusters].sort((a, b) => a.depth_int - b.depth_int)) {
    if (!item.name || byName.has(item.name)) continue
    const branch: Branch = {
      summary: item.md_with_weight,
      children: new Map(),
      documents: [],
    }
    const parent = byName.get(item.parent_kwd) ?? root
    parent.children.set(item.name, branch)
    byName.set(item.name, branch)
  }
  // Only the returned document records are readable. Cluster IDs alone are not links.
  for (const doc of documents) {
    if (!doc.doc_id || ['.', '..'].includes(doc.doc_id)) continue
    const parent = byName.get(doc.parent_kwd) ?? root
    parent.documents.push(doc)
  }
  return root
}

function Entries({ id, branch }: { id: string; branch: Branch }) {
  const { t } = useTranslation()
  return (
    <ul className="space-y-space-sm border-s border-line py-space-xs ps-space-base break-words">
      {Array.from(branch.children, ([key, child]) => (
        <li key={key}>
          <Collapsible>
            <CollapsibleTrigger className="group flex w-full cursor-pointer items-start gap-space-xs rounded-radius-sm text-start font-medium focus-ring hover:text-accent-fg">
              <ChevronRight
                aria-hidden
                className="size-icon-sm shrink-0 transition-transform group-data-panel-open:rotate-90"
              />
              <span className="min-w-0">
                {child.summary || t('knowledge.compilation.treeNode')}
              </span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Entries id={id} branch={child} />
            </CollapsibleContent>
          </Collapsible>
        </li>
      ))}
      {branch.documents.map(({ doc_id, name, md_with_weight }) => (
        <li key={doc_id}>
          <Link
            className="text-accent-fg focus-ring hover:underline"
            to={
              ROUTES.KNOWLEDGE +
              '/' +
              encodeURIComponent(id) +
              '/documents/' +
              encodeURIComponent(doc_id) +
              '/chunks'
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            {name || t('knowledge.compilation.sourceDocument')}
          </Link>
          <p className="whitespace-pre-wrap text-fg-muted">{md_with_weight}</p>
        </li>
      ))}
    </ul>
  )
}

function OutlineContent({ id }: { id: string }) {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: compilationKeys.result(id, 'navigation'),
    queryFn: ({ signal }) => compilationAPI.navigation(id, signal),
    select: buildOutline,
    retry: false,
    gcTime: 0,
  })
  if (query.isError)
    return <Feedback error={query.error} retry={() => void query.refetch()} />
  if (query.isPending) return <output>{t('knowledge.common.loading')}</output>
  if (!query.data.children.size && !query.data.documents.length)
    return <p className="text-fg-muted">{t('knowledge.compilation.empty')}</p>
  return <Entries id={id} branch={query.data} />
}

export function DocumentOutline({ id }: { id: string }) {
  const { t } = useTranslation()
  return (
    <CollapsibleSection
      title={t('knowledge.compilation.sources')}
      className="rounded-radius-md border border-line p-space-sm"
      contentClassName="pt-space-sm"
    >
      <OutlineContent id={id} />
    </CollapsibleSection>
  )
}
