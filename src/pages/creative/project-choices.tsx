import { useState, type ReactNode } from 'react'
import { ChevronRight, Film, Layers } from 'lucide-react'
import type { ListedProject } from '@/api/creative-document'
import { ROUTES } from '@/constants'
import { DialogBody } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useSkillText } from '@/components/skill-use/model'
import { ProjectCover, useProjectIndex } from './recent'
import { useVisible } from './media'
import { dateTime, Problem, useText } from './common'
import './quick-trial.css'

type Destination = { pid: string; bid: string }
type Entry = {
  project: ListedProject
  branch: ListedProject['branches'][number]
}
type Options = {
  owner: string
  scope: 'story' | 'board'
  select: (target: Destination) => void
}
function Row({
  item,
  owner,
  scope,
  select,
  repeated,
}: Options & { item: Entry; repeated: boolean }) {
  const { project: p, branch: b } = item
  const { ref, visible } = useVisible<HTMLButtonElement>()
  const tx = useSkillText()
  const studio = useText()
  const board = scope === 'board'
  const Icon = board ? Layers : Film
  const label = b.head_label?.trim()
  const note =
    label && label !== p.title && label !== b.title ? label : undefined
  const compare = p.branches.length > 1 || (repeated && !!note)
  const title = compare ? (note ?? b.title) : p.title
  const detail = compare ? p.title : note
  return (
    <button
      ref={ref}
      className="mu-project"
      type="button"
      onClick={() => select({ pid: p.id, bid: b.id })}
    >
      <span className="mu-project-cover">
        {visible && (b.cover_id || (board && b.board_preview)) ? (
          <ProjectCover space={{ owner, pid: p.id }} branch={b} board={board} />
        ) : (
          <Icon aria-hidden />
        )}
      </span>
      <span>
        <strong dir="auto" className="line-clamp-2" title={title}>
          {title}
        </strong>
        <bdi className="line-clamp-2" title={detail}>
          {detail && <bdi>{detail}</bdi>}
          {(!compare || note) && detail && ' · '}
          {(!compare || note) && <bdi>{b.title}</bdi>}
        </bdi>
        <small>
          {tx('revision', { n: b.head })} ·{' '}
          {board
            ? studio('layerCount', { n: b.layers })
            : tx('clipCount', { n: b.clips })}{' '}
          <time dateTime={b.updated_at}>· {dateTime(b.updated_at)}</time>
        </small>
      </span>
      <ChevronRight aria-hidden />
    </button>
  )
}

export function ProjectChoices({
  children,
  include,
  empty,
  ...options
}: Options & {
  children?: ReactNode
  include?: (entry: Entry) => boolean
  empty?: ReactNode
}) {
  const projects = useProjectIndex(options.owner)
  const tx = useSkillText()
  const studio = useText()
  const [search, setSearch] = useState('')
  const items =
    projects.data?.flatMap((project) =>
      project.branches
        .filter((b) => options.scope !== 'board' || b.layers > 0)
        .map((branch) => ({ project, branch }))
        .filter((entry) => !include || include(entry)),
    ) ?? []
  const titles = new Map<string, number>()
  for (const { project } of items)
    titles.set(project.title, (titles.get(project.title) ?? 0) + 1)
  const query = items.length > 4 ? search.trim().toLocaleLowerCase() : ''
  const results = query
    ? items.filter(({ project: p, branch: b }) =>
        [p.title, b.title, b.head_label].some((s) =>
          s?.toLocaleLowerCase().includes(query),
        ),
      )
    : items
  return (
    <DialogBody>
      <div className="mu-trial-stack">
        {children}
        {projects.isError ? (
          <Problem reason={projects.error}>
            <Button variant="outline" onClick={() => void projects.refetch()}>
              {studio('retry')}
            </Button>
          </Problem>
        ) : !projects.isFetchedAfterMount ? (
          <output>{tx('busy')}</output>
        ) : !items.length ? (
          (empty ?? (
            <a href={ROUTES.CREATIVE} className="text-accent-fg underline">
              {options.scope === 'board'
                ? studio('xrNoBoard')
                : tx('emptyProjects')}
            </a>
          ))
        ) : (
          <>
            {items.length > 4 && (
              <Input
                type="search"
                aria-label={studio('xrFindProject')}
                placeholder={studio('xrFindProject')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
            {!results.length && <output>{studio('xrNoProject')}</output>}
            {results.map((item) => (
              <Row
                key={item.branch.id}
                item={item}
                repeated={(titles.get(item.project.title) ?? 0) > 1}
                {...options}
              />
            ))}
          </>
        )}
      </div>
    </DialogBody>
  )
}
