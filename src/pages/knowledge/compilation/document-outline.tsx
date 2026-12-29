import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { compilationAPI } from '@/api/knowledge-compilation'
import type {
  NavigationItem,
  NavigationResult,
} from '@/api/knowledge-navigation'
import { NavigationChapters } from './wiki/navigation-chapters'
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

type Options = {
  id: string
  remove?: Removal
  revision?: string
  trail: string[]
  keywords: string
  forest?: Map<string, NavigationItem[]>
}

function Branch({ options, name }: { options: Options; name: string }) {
  const { id, revision, remove, trail } = options
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: compilationKeys.result(
      id,
      'navigation',
      'children',
      revision ?? '',
      name,
    ),
    queryFn: ({ signal }) =>
      compilationAPI.navigationChildren(id, name, '', signal),
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
  })
  if (query.isError)
    return <Feedback error={query.error} retry={() => void query.refetch()} />
  if (query.isPending) return <output>{t('knowledge.common.loading')}</output>
  const data = query.data
  if (
    data.revision !== revision ||
    data.items.some((row) => row.type === 'cluster' && trail.includes(row.name))
  ) {
    return (
      <p role="alert" className="text-danger-fg">
        {t('knowledge.compilation.navigationConflict')}
      </p>
    )
  }
  if (!data.items.length)
    return (
      <p className="text-fg-muted">
        {t('knowledge.compilation.navigationEmptyBranch')}
      </p>
    )
  return (
    <Entries
      options={{
        ...options,
        remove: data.can_delete === true ? remove : undefined,
      }}
      nodes={data.items}
    />
  )
}

function highlight(value: string, text: string) {
  if (!text) return value
  const start = value.toLowerCase().indexOf(text.toLowerCase())
  if (start < 0) return value
  const end = start + text.length
  return (
    <>
      {value.slice(0, start)}
      <mark className="bg-highlight-bg text-highlight-fg">
        {value.slice(start, end)}
      </mark>
      {value.slice(end)}
    </>
  )
}

function Entries({
  options,
  nodes,
}: {
  options: Options
  nodes: NavigationItem[]
}) {
  const { id, remove, keywords, forest, trail } = options
  const { t } = useTranslation()
  return (
    <ul className="space-y-space-sm border-s border-line py-space-xs ps-space-sm break-words">
      {nodes.map((node) => {
        if (node.type === 'cluster') {
          const label = node.description || t('knowledge.compilation.treeNode')
          const children = forest?.get(node.name)
          const childOptions = { ...options, trail: [...trail, node.name] }
          const expandable = forest ? !!children?.length : node.has_children
          return (
            <li key={node.name}>
              <Collapsible defaultOpen={!!forest}>
                <div className="flex min-w-0 items-center gap-space-xs">
                  {expandable ? (
                    <CollapsibleTrigger className="group flex min-w-0 flex-1 cursor-pointer items-center gap-space-xs rounded-radius-sm py-space-xs text-start font-medium focus-ring hover:text-accent-fg">
                      <ChevronRight
                        aria-hidden
                        className="size-icon-sm shrink-0 transition-transform group-data-panel-open:rotate-90"
                      />
                      <span className="min-w-0 wrap-anywhere">{label}</span>
                      {!forest && (
                        <span
                          aria-hidden
                          className="ms-auto text-xs text-fg-muted tabular-nums"
                        >
                          {node.doc_count}
                        </span>
                      )}
                    </CollapsibleTrigger>
                  ) : (
                    <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                      {label}
                    </span>
                  )}
                  {remove && node.id && (
                    <RemoveButton
                      node={node.id}
                      label={label}
                      count={node.doc_count}
                      remove={remove}
                    />
                  )}
                </div>
                {expandable && (
                  <CollapsibleContent>
                    {children ? (
                      <Entries options={childOptions} nodes={children} />
                    ) : (
                      <Branch options={childOptions} name={node.name} />
                    )}
                  </CollapsibleContent>
                )}
              </Collapsible>
            </li>
          )
        }
        const title = node.name || t('knowledge.compilation.sourceDocument')
        const term = node.match_kind === 'chapter' ? '' : keywords
        return (
          <li key={'doc:' + node.doc_id}>
            <div className="flex min-w-0 items-center gap-space-xs">
              <Link
                className="min-w-0 flex-1 wrap-anywhere text-accent-fg focus-ring hover:underline"
                to={
                  ROUTES.KNOWLEDGE +
                  '/' +
                  encodeURIComponent(id) +
                  '/documents/' +
                  encodeURIComponent(node.doc_id) +
                  '/chunks'
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                {highlight(title, term)}
              </Link>
              {remove && node.id && (
                <RemoveButton
                  node={node.id}
                  label={[title, node.description].filter(Boolean).join(' — ')}
                  count={1}
                  remove={remove}
                />
              )}
            </div>
            <p className="wrap-anywhere whitespace-pre-wrap text-fg-muted">
              {highlight(node.description, term)}
            </p>
            {node.matched_chapters?.length ? (
              <NavigationChapters
                id={id}
                doc={node.doc_id}
                names={node.matched_chapters}
              />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export function NavigationEntries({
  id,
  data,
  remove,
  keywords = '',
}: {
  id: string
  data: NavigationResult
  remove?: Removal
  keywords?: string
}) {
  const forest = keywords ? new Map<string, NavigationItem[]>() : undefined
  if (forest)
    for (const row of data.items) {
      const name = row.parent_kwd ?? 'root'
      const children = forest.get(name) ?? []
      children.push(row)
      forest.set(name, children)
    }
  const options = {
    id,
    revision: data.revision,
    remove,
    keywords,
    forest,
    trail: [],
  }
  return (
    <Entries
      options={options}
      nodes={forest ? (forest.get('root') ?? []) : data.items}
    />
  )
}

function OutlineContent({ id }: { id: string }) {
  const { t } = useTranslation()
  const query = useQuery({
    queryKey: compilationKeys.result(id, 'navigation', 'root', ''),
    queryFn: ({ signal }) => compilationAPI.navigation(id, '', signal),
    retry: false,
    gcTime: 0,
  })
  if (query.isError)
    return <Feedback error={query.error} retry={() => void query.refetch()} />
  if (query.isPending) return <output>{t('knowledge.common.loading')}</output>
  if (!query.data.items.length)
    return <p className="text-fg-muted">{t('knowledge.compilation.empty')}</p>
  return <NavigationEntries id={id} data={query.data} />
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
