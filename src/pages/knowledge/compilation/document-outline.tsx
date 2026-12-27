import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  compilationAPI,
  type CompilationNavigation,
} from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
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
  id?: string
  count: number
  children: Map<string, Branch>
  documents: CompilationNavigation['documents']
  summary: string
}

function buildOutline({ clusters, documents }: CompilationNavigation) {
  const root: Branch = {
    children: new Map(),
    documents: [],
    summary: '',
    count: documents.length,
  }
  const byName = new Map<string, Branch>([['root', root]])
  // Attach parents first. A stale or missing parent must not hide its sources.
  for (const item of [...clusters].sort((a, b) => a.depth_int - b.depth_int)) {
    if (!item.name || byName.has(item.name)) continue
    const branch: Branch = {
      id: item.id,
      count: item.doc_ids_kwd.length,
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

type Removal = (node: string, label: string, count: number) => void

function RemoveButton({
  node,
  label,
  count,
  remove,
}: {
  node: string
  label: string
  count: number
  remove: Removal
}) {
  const { t } = useTranslation()
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={t('knowledge.compilation.navigationRemove', { name: label })}
      onClick={() => remove(node, label, count)}
    >
      <Trash2 aria-hidden className="size-icon-sm" />
    </Button>
  )
}

function Entries({
  id,
  branch,
  remove,
}: {
  id: string
  branch: Branch
  remove?: Removal
}) {
  const { t } = useTranslation()
  return (
    <ul className="space-y-space-sm border-s border-line py-space-xs ps-space-base break-words">
      {Array.from(branch.children, ([key, child]) => {
        const label = child.summary || t('knowledge.compilation.treeNode')
        const canExpand = child.children.size > 0 || child.documents.length > 0
        return (
          <li key={key}>
            <Collapsible>
              <div className="flex min-w-0 items-start gap-space-xs">
                {canExpand ? (
                  <CollapsibleTrigger className="group flex min-w-0 flex-1 cursor-pointer items-start gap-space-xs rounded-radius-sm text-start font-medium focus-ring hover:text-accent-fg">
                    <ChevronRight
                      aria-hidden
                      className="size-icon-sm shrink-0 transition-transform group-data-panel-open:rotate-90"
                    />
                    <span className="min-w-0 wrap-anywhere">{label}</span>
                    <span
                      aria-hidden
                      className="ms-auto text-xs text-fg-muted tabular-nums"
                    >
                      {child.count}
                    </span>
                  </CollapsibleTrigger>
                ) : (
                  <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                    {label}
                  </span>
                )}
                {remove && child.id && (
                  <RemoveButton
                    node={child.id}
                    label={label}
                    count={child.count}
                    remove={remove}
                  />
                )}
              </div>
              {canExpand && (
                <CollapsibleContent>
                  <Entries id={id} branch={child} remove={remove} />
                </CollapsibleContent>
              )}
            </Collapsible>
          </li>
        )
      })}
      {branch.documents.map(({ id: node, doc_id, name, md_with_weight }) => (
        <li key={doc_id}>
          <div className="flex min-w-0 items-start gap-space-xs">
            <Link
              className="min-w-0 flex-1 wrap-anywhere text-accent-fg focus-ring hover:underline"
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
            {remove && node && (
              <RemoveButton
                node={node}
                label={[
                  name || t('knowledge.compilation.sourceDocument'),
                  md_with_weight,
                ]
                  .filter(Boolean)
                  .join(' — ')}
                count={1}
                remove={remove}
              />
            )}
          </div>
          <p className="wrap-anywhere whitespace-pre-wrap text-fg-muted">
            {md_with_weight}
          </p>
        </li>
      ))}
    </ul>
  )
}

export function NavigationEntries({
  id,
  data,
  remove,
}: {
  id: string
  data: CompilationNavigation
  remove?: Removal
}) {
  return <Entries id={id} branch={buildOutline(data)} remove={remove} />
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
