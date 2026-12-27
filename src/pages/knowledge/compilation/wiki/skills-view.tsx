import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { compilationAPI, type SkillNode } from '@/api/knowledge-compilation'
import { PageLoadingState } from '@/components/patterns/page-states'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { DownloadMarkdown } from '../article-tools'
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
import { articleBody } from './pages'
import { ReadingLayout, ReadingPage, ReadingPending } from './reading-layout'
import { useReadingPanel, type PanelControl } from './reading-panel'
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
    queryFn: () => compilationAPI.skills(id),
    ...skillChecks,
    enabled,
    retry: false,
  })

interface SkillEntry {
  name: string
  depth: number
}

const flatten = (nodes: SkillNode[], depth = 0): SkillEntry[] =>
  nodes.flatMap(({ skill_kwd, children_kwd = [] }) => [
    { name: skill_kwd, depth },
    ...flatten(children_kwd, depth + 1),
  ])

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
  const [listOpen, setListOpen] = useState(false)
  const entries = useMemo(
    () => flatten(skills.data?.skill_with_weight ?? []),
    [skills.data],
  )
  const current = address.skill ?? entries[0]?.name ?? ''
  const panel = useReadingPanel(id, current)
  if (skills.isPending) return <PageLoadingState />
  if (skills.isError)
    return (
      <div className="wiki-notice">
        <Feedback error={skills.error} retry={() => void skills.refetch()} />
      </div>
    )
  const notice = <BuildNotice build={build} address={address} />
  if (!entries.length)
    return (
      <>
        {notice}
        <EmptyResults build={build} address={address} />
      </>
    )
  const label = t('knowledge.compilation.skillList')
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
          <nav
            aria-label={label}
            className="scroll-area h-full overflow-y-auto p-space-sm"
          >
            <ul>
              {entries.map(({ name, depth }) => (
                <li key={name}>
                  <Link
                    to={address.to({ skill: name })}
                    aria-current={name === current ? 'page' : undefined}
                    onClick={() => setListOpen(false)}
                    className="wiki-entry"
                    data-depth={Math.min(depth, 3)}
                  >
                    <span className="min-w-0 truncate">{name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        }
      >
        <SkillReader key={current} id={id} name={current} panel={panel} />
      </ReadingLayout>
    </>
  )
}

function SkillReader({
  id,
  name,
  panel: { panel, open },
}: {
  id: string
  name: string
  panel: PanelControl
}) {
  const { t } = useTranslation()
  const skill = useQuery({
    queryKey: compilationKeys.result(id, 'skill', name),
    queryFn: () => compilationAPI.skill(id, name),
    ...skillChecks,
    retry: false,
  })
  const sources = numberSources(id, skill.data?.source_doc_ids)
  if (skill.isPending) return <ReadingPending />
  if (skill.isError)
    return (
      <div className="wiki-notice">
        <Feedback error={skill.error} retry={() => void skill.refetch()} />
      </div>
    )
  if (!skill.data)
    return (
      <p className="p-space-lg text-sm text-fg-muted">
        {t('knowledge.compilation.skillGone')}
      </p>
    )
  const text = skill.data.md_with_weight
  const openSource = (source: NumberedSource) =>
    open({ kind: 'source', source })
  return (
    <ReadingPage
      title={name}
      tools={
        <>
          <CreateMethod dataset={id} node={skill.data.id} />
          <DownloadMarkdown title={name} content={text} />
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
      <Markdown text={articleBody(name, text)} className="break-words" />
    </ReadingPage>
  )
}
