import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { wikiLink } from './wiki-link'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import {
  compilationAPI,
  type ArtifactItem,
  type ArtifactTopic,
  type SkillNode,
  type CompilationKind,
} from '@/api/knowledge-compilation'
import {
  compilationKeys,
  useCompilationTask,
} from '@/hooks/use-knowledge-compilation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Textarea } from '@/components/ui/textarea'
import { Representation } from './representation'
import { Feedback, Pager } from './common'

import { Markdown } from './markdown'
import { CreateMethod } from './method-author'
import { History } from './history'
import { DownloadMarkdown, Sources } from './article-tools'
function DraftGuard() {
  const { t } = useTranslation()
  const leaving = useLeaveGuard(true, { holdQuery: true })
  return (
    <ConfirmDialog
      open={leaving.held}
      onOpenChange={(open) => {
        if (!open) leaving.stay()
      }}
      title={t('knowledge.common.unsaved.title')}
      cancelLabel={t('knowledge.common.unsaved.keep')}
      confirmLabel={t('knowledge.common.unsaved.discard')}
      variant="destructive"
      onConfirm={leaving.leave}
    />
  )
}

export function Article({ id, page }: { id: string; page: ArtifactItem }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const source = JSON.stringify([id, page.page_type, page.slug])
  const target =
    params.get('wikiFrom') === source
      ? wikiLink(params.get('wiki') ?? '', id)
      : null
  const current = target ?? page
  const go = (next?: ArtifactItem) => {
    const updated = new URLSearchParams(params)
    if (next) {
      if (next.slug === current.slug && next.page_type === current.page_type)
        return
      updated.set('wikiFrom', source)
      updated.set('wiki', next.page_type + '/' + encodeURIComponent(next.slug))
    } else {
      updated.delete('wikiFrom')
      updated.delete('wiki')
    }
    setParams(updated, { preventScrollReset: true })
  }
  return (
    <>
      {target && (
        <Button type="button" size="sm" variant="ghost" onClick={() => go()}>
          {t('common.back')} · {page.title || page.slug}
        </Button>
      )}
      <ArticleBody
        key={JSON.stringify([id, current.page_type, current.slug])}
        id={id}
        page={current}
        onWiki={go}
        linked={!!target}
      />
    </>
  )
}

function ArticleBody({
  id,
  page,
  onWiki,
  linked,
}: {
  id: string
  page: ArtifactItem
  onWiki: (item: ArtifactItem) => void
  linked: boolean
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const key = compilationKeys.result(id, 'article', page.page_type, page.slug)
  const article = useQuery({
    queryKey: key,
    queryFn: () => compilationAPI.article(id, page),
    retry: false,
  })
  const [draft, edit] = useState<string | null>(null)
  const [comments, describe] = useState('')
  const [preview, toggle] = useState(false)
  const save = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (content: string) => {
      const result = await compilationAPI.update(
        id,
        page,
        content,
        comments.trim(),
      )
      if (!result) throw new APIError(404, 'MISSING_PAGE', 'Missing page')
      return result
    },
    onSuccess: async (result) => {
      client.setQueryData(key, result)
      edit(null)
      await client.invalidateQueries({
        queryKey: compilationKeys.result(id, 'versions', page.slug),
      })
      await client.invalidateQueries({
        queryKey: compilationKeys.result(id, 'graph'),
      })
      await client.invalidateQueries({
        queryKey: compilationKeys.result(id, 'search'),
      })
      await client.invalidateQueries({
        queryKey: compilationKeys.result(id, 'articles'),
      })
    },
  })
  function beginEdit(content: string) {
    save.reset()
    describe('')
    toggle(false)
    edit(content)
  }
  if (article.isPending) return t('knowledge.common.loading')
  if (article.isError)
    return (
      <Feedback error={article.error} retry={() => void article.refetch()} />
    )
  const data = article.data
  if (!data) return t('knowledge.compilation.empty')
  return (
    <article className="grid min-w-0 gap-space-sm py-space-sm">
      {linked && (
        <h4 className="font-medium break-words">{data.title || page.slug}</h4>
      )}
      {draft !== null &&
        (draft !== data.content_md_rendered || comments.trim() !== '') && (
          <DraftGuard />
        )}
      {draft === null ? (
        <>
          <Markdown
            text={data.content_md_rendered}
            dataset={id}
            onWiki={onWiki}
          />
          <div className="flex flex-wrap items-center gap-space-xs">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => beginEdit(data.content_md_rendered)}
            >
              {t('common.edit')}
            </Button>
            <DownloadMarkdown
              title={page.title}
              content={data.content_md_rendered}
            />
            {save.isSuccess && (
              <output>{t('knowledge.compilation.saved')}</output>
            )}
          </div>
          <Sources id={id} docs={data.source_doc_ids} />
          {data.id && (
            <History id={id} slug={data.slug} beginEdit={beginEdit} />
          )}
        </>
      ) : (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={preview}
            onClick={() => toggle(!preview)}
          >
            {t('knowledge.compilation.preview')}
          </Button>
          {preview ? (
            <Markdown
              text={draft}
              dataset={id}
              onWiki={save.isPending ? undefined : onWiki}
            />
          ) : (
            <Textarea
              rows={10}
              aria-label={t('knowledge.compilation.article')}
              value={draft}
              onChange={(event) => edit(event.target.value)}
              disabled={save.isPending}
              maxLength={2000000}
            />
          )}
          <Textarea
            aria-label={t('knowledge.compilation.message')}
            placeholder={t('knowledge.compilation.message')}
            rows={2}
            maxLength={4096}
            required
            value={comments}
            onChange={(event) => describe(event.target.value)}
            disabled={save.isPending}
          />
          <Feedback error={save.error} />
          <div className="flex gap-space-xs">
            <Button
              type="button"
              disabled={
                save.isPending ||
                !draft.trim() ||
                !comments.trim() ||
                draft === data.content_md_rendered
              }
              onClick={() => save.mutate(draft)}
            >
              {t('knowledge.common.save')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => edit(null)}
            >
              {t('knowledge.common.cancel')}
            </Button>
          </div>
        </>
      )}
    </article>
  )
}
function Wiki({ id }: { id: string }) {
  const { t } = useTranslation()
  const [page, change] = useState(1)
  const [active, open] = useState('')
  const [showGraph, toggle] = useState(false)
  const [topic, setTopic] = useState('')
  const topics = useQuery({
    queryKey: compilationKeys.result(id, 'articles', 'topics'),
    queryFn: async ({ signal }) => {
      const folders: ArtifactTopic[] = []
      for (let next = 1; ; next++) {
        const { items, total } = await compilationAPI.artifactTopics(
          id,
          { page: next, page_size: 200 },
          signal,
        )
        folders.push(...items)
        if (!items.length || folders.length >= total) return folders
      }
    },
    retry: false,
  })
  const articles = useQuery({
    queryKey: compilationKeys.result(id, 'articles', page, topic),
    queryFn: ({ signal }) => compilationAPI.articles(id, page, topic, signal),
    retry: false,
  })
  const graph = useQuery({
    queryKey: compilationKeys.result(id, 'graph'),
    queryFn: () => compilationAPI.graph(id),
    enabled: showGraph,
    retry: false,
  })
  return (
    <>
      <Feedback error={topics.error} retry={() => void topics.refetch()} />
      {(topic || !!topics.data?.length) && (
        <SelectWithSearch
          value={topic}
          allowClear
          placeholder={t('knowledge.compilation.allTopics')}
          ariaLabel={t('knowledge.compilation.filterTopic')}
          fallbackLabel={topic}
          onChange={(value) => {
            setTopic(value)
            change(1)
            open('')
            toggle(false)
          }}
          options={(topics.data ?? []).map(({ topic, title, page_count }) => ({
            value: topic,
            label:
              page_count > 0
                ? `${title || topic} (${page_count})`
                : title || topic,
          }))}
        />
      )}
      <Feedback error={articles.error} retry={() => void articles.refetch()} />
      {articles.isPending && t('knowledge.common.loading')}
      {articles.data?.total === 0 && (
        <p className="text-fg-muted">{t('knowledge.compilation.empty')}</p>
      )}
      {articles.data?.items.map((item) => {
        const identity = JSON.stringify([item.page_type, item.slug])
        const selected = active === identity
        return (
          <div
            className="min-w-0 border-t border-line pt-space-sm"
            key={identity}
          >
            <button
              className="w-full cursor-pointer rounded-radius-md py-space-xs text-left break-words text-accent-fg focus-ring hover:underline"
              type="button"
              aria-expanded={selected}
              onClick={() => open(selected ? '' : identity)}
            >
              {item.title || item.slug}
            </button>
            {!topic && item.topic && (
              <p className="truncate text-xs text-fg-subtle">{item.topic}</p>
            )}
            {selected ? (
              <Article id={id} page={item} />
            ) : (
              <p className="line-clamp-2 text-fg-muted">{item.summary}</p>
            )}
          </div>
        )
      })}
      <Pager
        page={page}
        total={articles.data?.total ?? 0}
        change={(value) => {
          change(value)
          open('')
        }}
      />
      {!topic && !!articles.data?.total && (
        <details onToggle={(event) => toggle(event.currentTarget.open)}>
          <summary className="cursor-pointer font-medium">
            {t('knowledge.compilation.graph')}
          </summary>
          <Feedback error={graph.error} retry={() => void graph.refetch()} />
          {graph.isPending && t('knowledge.common.loading')}
          {graph.data && showGraph && (
            <Representation
              graph={graph.data}
              details={(node) =>
                node.slug && node.type ? (
                  <Article
                    id={id}
                    page={{
                      slug: node.slug,
                      page_type: node.type,
                      title: node.name,
                    }}
                  />
                ) : null
              }
            />
          )}
        </details>
      )}
    </>
  )
}
const skillChecks = {
  staleTime: 0,
  gcTime: 0,
  refetchOnWindowFocus: 'always',
} as const
function Skill({ id, node }: { id: string; node: SkillNode }) {
  const { t } = useTranslation()
  const [enabled, toggle] = useState(false)
  const skill = useQuery({
    queryKey: compilationKeys.result(id, 'skill', node.skill_kwd),
    queryFn: () => compilationAPI.skill(id, node.skill_kwd),
    ...skillChecks,
    enabled,
    retry: false,
  })
  return (
    <details
      className="min-w-0 break-words"
      onToggle={(event) => toggle(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">{node.skill_kwd}</summary>
      {enabled && (
        <div className="grid min-w-0 gap-space-sm border-l border-line pl-space-sm">
          <Feedback error={skill.error} retry={() => void skill.refetch()} />
          {skill.isPending && t('knowledge.common.loading')}
          {skill.data && !skill.isError ? (
            <>
              <CreateMethod dataset={id} node={skill.data.id} />
              <Markdown text={skill.data.md_with_weight} />
              <DownloadMarkdown
                title={node.skill_kwd}
                content={skill.data.md_with_weight}
              />
              <Sources id={id} docs={skill.data.source_doc_ids} />
            </>
          ) : (
            skill.isSuccess && t('knowledge.compilation.empty')
          )}
          {node.children_kwd?.map((child) => (
            <Skill key={child.skill_kwd} id={id} node={child} />
          ))}
        </div>
      )}
    </details>
  )
}
function Skills({ id }: { id: string }) {
  const { t } = useTranslation()
  const tree = useQuery({
    queryKey: compilationKeys.result(id, 'skills'),
    queryFn: () => compilationAPI.skills(id),
    ...skillChecks,
    retry: false,
  })
  if (tree.isError)
    return <Feedback error={tree.error} retry={() => void tree.refetch()} />
  if (tree.isPending) return t('knowledge.common.loading')
  if (!tree.data?.skill_with_weight.length)
    return <p className="text-fg-muted">{t('knowledge.compilation.empty')}</p>
  return tree.data.skill_with_weight.map((node) => (
    <Skill key={node.skill_kwd} id={id} node={node} />
  ))
}
function Task({ id, kind }: { id: string; kind: CompilationKind }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { trace, submit } = useCompilationTask(id, kind)
  const [confirm, ask] = useState(false)
  const progress = trace.data?.progress
  const active = typeof progress === 'number' && progress >= 0 && progress < 1
  const refresh = () =>
    void client.invalidateQueries({ queryKey: compilationKeys.dataset(id) })
  const disabled = trace.isFetching || submit.isPending || trace.isError
  return (
    <>
      <p className="text-fg-muted">
        {kind === 'artifact'
          ? t('knowledge.compilation.wikiNote')
          : t('knowledge.compilation.skillNote')}
      </p>
      <div className="flex flex-wrap items-center gap-space-xs">
        <Button
          type="button"
          disabled={disabled}
          onClick={() => submit.mutate(active ? 'stop' : 'run')}
        >
          {active
            ? t('knowledge.compilation.stop')
            : t('knowledge.compilation.run')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={trace.isFetching}
          onClick={refresh}
        >
          {t('knowledge.common.refresh')}
        </Button>
        {!active && trace.data?.id && (
          <Button
            variant="ghost"
            type="button"
            disabled={disabled}
            onClick={() => ask(true)}
          >
            {t('knowledge.compilation.clear')}
          </Button>
        )}
      </div>
      <Feedback error={trace.error} retry={refresh} />
      {!confirm && <Feedback error={submit.error} />}
      <ConfirmDialog
        open={confirm}
        onOpenChange={ask}
        title={t('knowledge.compilation.clear')}
        description={t('knowledge.compilation.clearNote')}
        variant="destructive"
        pending={submit.isPending}
        onConfirm={() =>
          submit.mutate('clear', { onSuccess: () => ask(false) })
        }
      >
        {t(`knowledge.compilation.${kind}`)}
        <Feedback error={submit.variables === 'clear' ? submit.error : null} />
      </ConfirmDialog>
      <output>
        {active ? (
          <span className="flex items-center gap-space-sm">
            {t('knowledge.compilation.running')}{' '}
            <progress value={progress} max={1} />
          </span>
        ) : typeof progress === 'number' ? (
          progress < 0 ? (
            t('knowledge.compilation.failed')
          ) : (
            t('knowledge.compilation.complete')
          )
        ) : submit.isSuccess && submit.variables === 'run' ? (
          t('knowledge.compilation.queued')
        ) : null}
      </output>
      <div
        key={trace.data?.id + ':' + (progress !== undefined && progress >= 1)}
        className="grid min-w-0 gap-space-sm"
      >
        {kind === 'artifact' ? <Wiki key={id} id={id} /> : <Skills id={id} />}
      </div>
    </>
  )
}
export function Results({ id }: { id: string }) {
  const { t } = useTranslation()
  const [kind, choose] = useState<CompilationKind>('artifact')
  return (
    <section className="flex min-w-0 flex-col gap-space-base">
      <h2 className="text-base font-semibold">
        {t('knowledge.compilation.output')}
      </h2>
      <div className="flex gap-space-xs">
        {(['artifact', 'skill'] as const).map((item) => (
          <Button
            type="button"
            key={item}
            aria-pressed={kind === item}
            variant={kind === item ? 'secondary' : 'ghost'}
            onClick={() => choose(item)}
          >
            {t(`knowledge.compilation.${item}`)}
          </Button>
        ))}
      </div>
      <Task key={kind} id={id} kind={kind} />
    </section>
  )
}
