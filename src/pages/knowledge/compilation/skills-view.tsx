import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, FileText, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { compilationAPI, type SkillNode } from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { DownloadMarkdown, Sources } from './article-tools'
import { Feedback } from './common'
import { Markdown } from './markdown'
import { CreateMethod } from './method-author'

const checks = {
  staleTime: 0,
  gcTime: 0,
  refetchOnWindowFocus: 'always',
  retry: false,
} as const

function matching(nodes: SkillNode[], term: string): SkillNode[] {
  if (!term) return nodes
  return nodes.flatMap((node) => {
    if (node.skill_kwd.toLowerCase().includes(term)) return [node]
    const children = matching(node.children_kwd ?? [], term)
    return children.length ? [{ ...node, children_kwd: children }] : []
  })
}

function indexTree(nodes: SkillNode[], names = new Set<string>()) {
  for (const node of nodes) {
    names.add(node.skill_kwd)
    if (node.children_kwd) indexTree(node.children_kwd, names)
  }
  return names
}

interface RowProps {
  node: SkillNode
  selected: string
  select: (key: string) => void
  confirm?: (key: string) => void
  disabled: boolean
}
function DirectoryRow({ node, ...actions }: RowProps) {
  const { t } = useTranslation()
  const [open, expand] = useState(true)
  const name = node.skill_kwd
  const current = name === actions.selected
  const folder = !!node.children_kwd?.length
  return (
    <li>
      <div
        className={
          current
            ? 'flex items-center rounded-radius-md bg-fill-muted'
            : 'flex items-center rounded-radius-md hover:bg-fill-hover'
        }
      >
        {folder ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-expanded={open}
            aria-label={t('knowledge.compilation.toggleSkill', { name })}
            onClick={() => expand(!open)}
          >
            {open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
          </Button>
        ) : (
          <span className="flex w-7 shrink-0 justify-center">
            <FileText aria-hidden className="size-icon-sm text-fg-muted" />
          </span>
        )}
        <button
          type="button"
          className="min-w-0 flex-1 cursor-pointer rounded-radius-sm py-space-xs text-left wrap-anywhere focus-ring aria-[current=page]:font-medium aria-[current=page]:text-accent-fg"
          aria-current={current ? 'page' : undefined}
          onClick={() => actions.select(name)}
        >
          {name}
        </button>
        {actions.confirm && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="hover:text-danger-fg"
            disabled={actions.disabled}
            aria-label={t('knowledge.compilation.deleteSkill', { name })}
            onClick={() => actions.confirm?.(name)}
          >
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
      {folder && open && (
        <ul className="ml-space-sm border-l border-line pl-space-xs">
          {node.children_kwd?.map((child) => (
            <DirectoryRow key={child.skill_kwd} node={child} {...actions} />
          ))}
        </ul>
      )}
    </li>
  )
}

function SkillPage({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation()
  const page = useQuery({
    queryKey: compilationKeys.result(id, 'skill', name),
    queryFn: ({ signal }) => compilationAPI.skill(id, name, signal),
    ...checks,
  })
  if (page.isError)
    return <Feedback error={page.error} retry={() => void page.refetch()} />
  if (page.isPending) return <output>{t('knowledge.common.loading')}</output>
  if (!page.data) return <p>{t('knowledge.compilation.empty')}</p>
  const body = page.data.md_with_weight
  // The generated YAML repeats the title and the opening lines of Overview.
  // Keep it in downloads, but do not let Markdown interpret it as a heading.
  const preview = body.replace(
    /^---\r?\nname: [^\r\n]*\r?\ndescription: >\r?\n {2}[^\r\n]*\r?\nlevel: \d+\r?\nnum_documents: \d+\r?\n---\r?\n\r?\n(?=## Overview)/,
    '',
  )
  return (
    <article className="grid min-w-0 gap-space-sm wrap-anywhere">
      <h4 className="text-base font-medium">{name}</h4>
      <div className="flex flex-wrap items-center gap-space-xs">
        <CreateMethod dataset={id} node={page.data.id} />
        <DownloadMarkdown title={name} content={body} />
      </div>
      <Markdown text={preview} />
      <Sources id={id} docs={page.data.source_doc_ids} />
    </article>
  )
}

function Split({ list, children }: { list: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()
  const container = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(false)
  useEffect(() => {
    if (!container.current) return
    const observer = new ResizeObserver(([entry]) =>
      setWide(entry.contentRect.width >= 680),
    )
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [])
  return (
    <div
      ref={container}
      className="min-w-0 overflow-hidden rounded-radius-lg border border-line"
    >
      {wide ? (
        <div className="h-[clamp(20rem,55dvh,45rem)]">
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel defaultSize="33%" minSize="13rem" maxSize="50%">
              {list}
            </ResizablePanel>
            <ResizableHandle
              withHandle
              aria-label={t('knowledge.compilation.resizeSkillList')}
            />
            <ResizablePanel minSize="18rem">{children}</ResizablePanel>
          </ResizablePanelGroup>
        </div>
      ) : (
        <>
          <div className="max-h-[42dvh] overflow-auto border-b border-line">
            {list}
          </div>
          {children}
        </>
      )}
    </div>
  )
}

type Deletion = { name?: string }
export function SkillsView({
  id,
  busy,
  completed,
}: {
  id: string
  busy: boolean
  completed?: string
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [selected, select] = useState('')
  const [filter, search] = useState('')
  const [heading, setHeading] = useState<HTMLHeadingElement | null>(null)
  const [pending, confirm] = useState<Deletion | null>(null)
  const term = useDeferredValue(filter.trim().toLowerCase())
  const tree = useQuery({
    queryKey: compilationKeys.result(id, 'skills'),
    queryFn: ({ signal }) => compilationAPI.skills(id, signal),
    ...checks,
  })
  const refresh = useCallback(
    () =>
      Promise.all(
        ['skill', 'skills'].map((kind) =>
          client.invalidateQueries({
            queryKey: compilationKeys.result(id, kind),
          }),
        ),
      ),
    [client, id],
  )
  const last = useRef(completed)
  useEffect(() => {
    if (completed && completed !== last.current) void refresh()
    last.current = completed
  }, [completed, refresh])
  const remove = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: ({ name }: Deletion) => compilationAPI.deleteSkills(id, name),
    onSuccess: async () => {
      search('')
      await Promise.all([
        refresh(),
        client.invalidateQueries({
          queryKey: compilationKeys.trace(id, 'skill'),
        }),
      ])
      confirm(null)
    },
  })
  const all = useMemo(
    () => indexTree(tree.data?.skill_with_weight ?? []),
    [tree.data],
  )
  const shown = useMemo(
    () => matching(tree.data?.skill_with_weight ?? [], term),
    [term, tree.data],
  )
  if (tree.isSuccess && selected && !all.has(selected)) select('')
  const canDelete = tree.data?.can_delete === true
  const disabled = busy || tree.isFetching || remove.isPending
  const ask = (name?: string) => {
    remove.reset()
    confirm({ name })
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <h3 ref={setHeading} tabIndex={-1} className="font-medium focus-ring">
          {t('knowledge.compilation.skillPages', { total: all.size })}
        </h3>
        {canDelete && !!all.size && !tree.isError && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => ask()}
          >
            <Trash2 aria-hidden />
            {t('knowledge.compilation.deleteSkillTree')}
          </Button>
        )}
      </div>
      {tree.isError ? (
        <Feedback error={tree.error} retry={() => void tree.refetch()} />
      ) : tree.isPending ? (
        <output>{t('knowledge.common.loading')}</output>
      ) : !all.size ? (
        <p className="text-fg-muted">{t('knowledge.compilation.empty')}</p>
      ) : (
        <Split
          list={
            <nav
              aria-label={t('knowledge.compilation.skill')}
              className="h-full space-y-space-sm overflow-auto p-space-sm"
            >
              <Input
                type="search"
                value={filter}
                onChange={(event) => search(event.target.value)}
                placeholder={t('knowledge.compilation.filterSkills')}
                aria-label={t('knowledge.compilation.filterSkills')}
              />
              {shown.length ? (
                <ul key={term ? 'search' : 'browse'}>
                  {shown.map((node) => (
                    <DirectoryRow
                      key={node.skill_kwd}
                      node={node}
                      selected={selected}
                      select={select}
                      confirm={canDelete ? ask : undefined}
                      disabled={disabled}
                    />
                  ))}
                </ul>
              ) : (
                <output>{t('knowledge.compilation.noMatches')}</output>
              )}
            </nav>
          }
        >
          <div className="h-full overflow-auto p-space-base">
            {selected && all.has(selected) ? (
              <SkillPage key={selected} name={selected} id={id} />
            ) : (
              <p className="text-fg-muted">
                {t('knowledge.compilation.chooseSkill')}
              </p>
            )}
          </div>
        </Split>
      )}
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(open) => {
          if (!open) {
            if (remove.isError) void refresh()
            confirm(null)
          }
        }}
        returnFocus={remove.isPending || remove.isSuccess ? heading : null}
        title={
          pending?.name
            ? t('knowledge.compilation.deleteSkillTitle')
            : t('knowledge.compilation.deleteSkillTreeTitle')
        }
        description={
          pending?.name
            ? t('knowledge.compilation.deleteSkillNote')
            : t('knowledge.compilation.deleteSkillTreeNote')
        }
        variant="destructive"
        confirmLabel={t('common.delete')}
        pending={remove.isPending}
        confirmDisabled={
          busy ||
          tree.isFetching ||
          tree.isError ||
          !canDelete ||
          (!!pending?.name && !all.has(pending.name))
        }
        onConfirm={() => pending && remove.mutate(pending)}
      >
        {pending?.name && <p className="wrap-anywhere">{pending.name}</p>}
        <Feedback error={remove.error} />
      </ConfirmDialog>
    </>
  )
}
