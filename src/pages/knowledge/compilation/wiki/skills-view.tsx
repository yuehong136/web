import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { compilationAPI, type SkillNode } from '@/api/knowledge-compilation'
import { PageLoadingState } from '@/components/patterns/page-states'
import { APIError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  compilationKeys,
  refreshAfterSkillDeletion,
} from '@/hooks/use-knowledge-compilation'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { ArticleTool, DownloadMarkdown } from '../article-tools'
import { Feedback } from '../common'
import { Markdown } from '../markdown'
import { CreateMethod } from '../method-author'
import {
  SourceList,
  SourceSummary,
  numberSources,
  type NumberedSource,
} from './article-sources'
import { BuildNotice } from './build-status'
import { articleBody, skillBody } from './pages'
import { ReadingLayout, ReadingPage, ReadingPending } from './reading-layout'
import { useReadingPanel, type PanelControl } from './reading-panel'
import { SearchField, useTopicSearch } from './topic-nav'
import type { Build } from './use-build'
import type { ReadingAddress } from './use-reading-address'
import { EmptyResults } from './wiki-view'

// A skill stops being usable the moment a document behind it changes.
const skillChecks = {
  staleTime: 0,
  gcTime: 0,
  refetchOnWindowFocus: 'always',
} as const

export const useSkills = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: compilationKeys.result(id, 'skills'),
    queryFn: ({ signal }) => compilationAPI.skills(id, signal),
    ...skillChecks,
    enabled,
    retry: false,
  })

interface SkillEntry {
  name: string
  depth: number
  /** Whether the skills under it are listed, where there are any. */
  open?: boolean
}

const NONE: ReadonlySet<string> = new Set()
const flatten = (nodes: SkillNode[], closed = NONE, depth = 0): SkillEntry[] =>
  nodes.flatMap(({ kwd: name, children = [] }) => {
    if (!children.length) return [{ name, depth }]
    const open = !closed.has(name)
    return [
      { name, depth, open },
      ...(open ? flatten(children, closed, depth + 1) : []),
    ]
  })

/** Skills with a matching name, with all that is under them and the way there. */
function matching(nodes: SkillNode[], query: string): SkillNode[] {
  return nodes.flatMap((node) => {
    if (node.kwd.toLowerCase().includes(query)) return [node]
    const children = matching(node.children ?? [], query)
    return children.length ? [{ ...node, children }] : []
  })
}

export function SkillsView({
  id,
  skills,
  build,
  address,
}: {
  id: string
  skills: ReturnType<typeof useSkills>
  build: Build
  address: ReadingAddress
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const client = useQueryClient()
  const search = useTopicSearch()
  const [listOpen, setListOpen] = useState(false)
  const [closed, setClosed] = useState(NONE)
  const [list, setList] = useState<HTMLElement | null>(null)
  const [deleting, askDelete] = useState('')
  const remove = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (name: string) => compilationAPI.deleteSkills(id, name),
    onSuccess: async () => {
      await refreshAfterSkillDeletion(client, id)
      // The page being read is gone: on to the first one that is left.
      await navigate(address.to({ skill: '' }), { replace: true })
      askDelete('')
    },
    // Also after a failure, which can come after the skill was deleted.
    onError: () =>
      client.invalidateQueries({ queryKey: compilationKeys.dataset(id) }),
  })
  const query = search.text.trim().toLowerCase()
  const nodes = skills.data?.tree
  const entries = useMemo(
    () =>
      query
        ? flatten(matching(nodes ?? [], query))
        : flatten(nodes ?? [], closed),
    [closed, nodes, query],
  )
  const current = address.skill ?? nodes?.[0]?.kwd ?? ''
  const panel = useReadingPanel(id, current)
  if (skills.isPending) return <PageLoadingState />
  if (skills.isError)
    return (
      <div className="wiki-notice">
        <Feedback error={skills.error} retry={() => void skills.refetch()} />
      </div>
    )
  const notice = <BuildNotice build={build} address={address} />
  if (!nodes?.length)
    return (
      <>
        {notice}
        <EmptyResults build={build} address={address} />
      </>
    )
  const label = t('knowledge.compilation.skillList')
  const busy = build.state === 'running' || skills.isFetching
  const toggle = (name: string) => {
    const next = new Set(closed)
    if (!next.delete(name)) next.add(name)
    setClosed(next)
  }
  return (
    <>
      {notice}
      <ReadingLayout
        label={label}
        current={current}
        open={listOpen}
        onOpenChange={setListOpen}
        inspector={panel.inspector}
        list={
          <div className="flex h-full min-h-0 flex-col">
            <SearchField
              search={search}
              label={t('knowledge.compilation.filterSkills')}
            />
            <nav
              ref={setList}
              tabIndex={-1}
              aria-label={label}
              className="scroll-area min-h-0 flex-1 overflow-y-auto px-space-sm pb-space-md outline-hidden"
            >
              <ul>
                {entries.map(({ name, depth, open }) => (
                  <li key={name} className="flex items-center">
                    <Link
                      to={address.to({ skill: name })}
                      aria-current={name === current ? 'page' : undefined}
                      onClick={() => setListOpen(false)}
                      className="wiki-entry min-w-0 flex-1"
                      data-depth={Math.min(depth, 3)}
                    >
                      <span className="min-w-0 truncate">{name}</span>
                    </Link>
                    {/* What was searched for is always in view. */}
                    {open !== undefined && !query && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-expanded={open}
                        aria-label={t('knowledge.compilation.toggleSkill', {
                          name,
                        })}
                        onClick={() => toggle(name)}
                      >
                        {open ? (
                          <ChevronDown aria-hidden className="size-icon-sm" />
                        ) : (
                          <ChevronRight aria-hidden className="size-icon-sm" />
                        )}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {!entries.length && (
                <output className="block px-space-sm py-space-xs text-sm text-fg-muted">
                  {t('knowledge.compilation.noSkillMatch')}
                </output>
              )}
            </nav>
          </div>
        }
      >
        <SkillReader
          key={current}
          id={id}
          name={current}
          panel={panel}
          deletable={skills.data?.can_delete === true}
          busy={busy}
          onDelete={() => {
            remove.reset()
            askDelete(current)
          }}
        />
      </ReadingLayout>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) askDelete('')
        }}
        returnFocus={remove.isPending || remove.isSuccess ? list : null}
        title={t('knowledge.compilation.deleteSkillTitle')}
        description={t('knowledge.compilation.deleteSkillNote')}
        variant="destructive"
        confirmLabel={t('common.delete')}
        pending={remove.isPending}
        confirmDisabled={busy}
        onConfirm={() => remove.mutate(deleting)}
      >
        <p className="wrap-anywhere">{deleting}</p>
        <Feedback error={remove.error} />
      </ConfirmDialog>
    </>
  )
}

function SkillReader({
  id,
  name,
  panel: { panel, open },
  deletable,
  busy,
  onDelete,
}: {
  id: string
  name: string
  panel: PanelControl
  deletable: boolean
  /** The list is being written or read, so it may not hold for long. */
  busy: boolean
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const skill = useQuery({
    queryKey: compilationKeys.result(id, 'skill', name),
    queryFn: async ({ signal }) => {
      // A page transition can discard its first mount before any bytes are needed.
      await Promise.resolve()
      signal.throwIfAborted()
      return compilationAPI.skill(id, name, signal)
    },
    ...skillChecks,
    retry: false,
  })
  const sources = numberSources(id, skill.data?.source_doc_ids)
  if (skill.isPending) return <ReadingPending />
  if (skill.error instanceof APIError && skill.error.status === 404)
    return (
      <p className="p-space-lg text-sm text-fg-muted">
        {t('knowledge.compilation.skillGone')}
      </p>
    )
  if (skill.isError)
    return (
      <div className="wiki-notice">
        <Feedback error={skill.error} retry={() => void skill.refetch()} />
      </div>
    )
  const text = skill.data.content_md
  const openSource = (source: NumberedSource) =>
    open({ kind: 'source', source })
  return (
    <ReadingPage
      title={name}
      tools={
        <>
          <CreateMethod dataset={id} node={skill.data.id} />
          <DownloadMarkdown title={name} content={text} />
          {deletable && (
            <ArticleTool
              icon={Trash2}
              label={t('knowledge.compilation.deleteSkill')}
              disabled={busy}
              onClick={onDelete}
            />
          )}
        </>
      }
      summary={<SourceSummary sources={sources} onOpen={openSource} />}
      footer={
        <SourceList
          sources={sources}
          active={panel?.kind === 'source' ? panel.source.id : undefined}
          onOpen={openSource}
        />
      }
    >
      <Markdown
        text={articleBody(name, skillBody(text))}
        className="break-words"
      />
    </ReadingPage>
  )
}
