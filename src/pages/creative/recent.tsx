import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { GitBranch, Layers, ImageOff } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { creative } from '@/api/creative'
import { studioId, type ListedProject } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ROUTES } from '@/constants'
import { dateTime, Problem, useText } from './common'
import { useMedia, useObjectUrl, useVisible, type Space } from './media'
import { timecode } from './timeline'

export const projectLink = (id: string, branch?: string) =>
  ROUTES.CREATIVE + '/' + id + (branch ? '?branch=' + branch : '')

export const requestedRender = (params: URLSearchParams) =>
  params.getAll('render').length === 1 &&
  !params.has('mission') &&
  !params.has('team')
    ? studioId.safeParse(params.get('render')).data
    : undefined

export function useProjectIndex(owner: string) {
  return useQuery({
    queryKey: ['creative', owner, 'projects'],
    queryFn: ({ signal }) => creative.projects(signal),
    retry: false,
    refetchOnMount: 'always',
  })
}

// Resolve a bare project link once. Refreshing an open tab must stay on its branch.
export function ResolveProject({ owner, pid }: Space) {
  const index = useProjectIndex(owner)
  const tx = useText()
  if (index.isFetching || !index.isFetchedAfterMount)
    return <output className="m-auto">{tx('loading')}</output>
  const current = index.data?.find((p) => p.id === pid)?.branches[0]
  if (index.error || !current)
    return (
      <Problem reason={index.error ?? 'studio_not_found'}>
        <Button variant="outline" onClick={() => void index.refetch()}>
          {tx('retry')}
        </Button>
      </Problem>
    )
  return <Navigate replace to={projectLink(pid, current.id)} />
}

export function ProjectCover({
  space,
  branch,
  board,
  still = false,
}: {
  space: Space
  branch: ListedProject['branches'][number]
  board: boolean
  still?: boolean
}) {
  const tx = useText()
  const proof = board ? branch.board_preview : undefined
  const asset = proof ? proof.frozen_id : branch.cover_id
  const revision = asset ? undefined : proof?.revision_id
  const existing = useMedia(
    space,
    asset ? { id: asset, variants: ['poster'] } : undefined,
    'poster',
  )
  const composed = useQuery({
    queryKey: ['creative', space.owner, 'board-poster', space.pid, revision],
    queryFn: ({ signal }) => creative.boardPoster(space.pid, revision!, signal),
    enabled: !!revision,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    gcTime: 90000,
  })
  const poster = useObjectUrl(composed.data)
  const url = revision ? poster : existing.url
  const isError = revision ? composed.isError : existing.isError
  return url ? (
    <>
      {still && (
        <img
          className="cs-matte"
          aria-hidden="true"
          alt=""
          decoding="async"
          draggable={false}
          src={url}
        />
      )}
      <img alt="" decoding="async" draggable={false} src={url} />
    </>
  ) : isError ? (
    <ImageOff aria-label={tx('media_offline')} className="size-icon-md" />
  ) : null
}

export function Recent({
  owner,
  project,
}: {
  owner: string
  project: ListedProject
}) {
  const { ref, visible } = useVisible<HTMLAnchorElement>()
  const tx = useText()
  const [bid, select] = useState<string>()
  const branch =
    project.branches.find((b) => b.id === bid) ?? project.branches[0]
  const { id, head, frames, cover_id, clips, layers } = branch
  const label = branch.head_label?.trim()
  const note =
    label && label !== project.title && label !== branch.title ? label : null
  const subhead = [
    clips ? tx('shots', { n: clips }) : '',
    layers ? tx('layerCount', { n: layers }) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <article className="cs-recent">
      <Link
        ref={ref}
        to={projectLink(project.id, id)}
        aria-label={
          project.title +
          ' · ' +
          branch.title +
          ' · ' +
          tx('vLabel', { n: head }) +
          (note ? ' · ' + note : '')
        }
      >
        <div className="cs-cover" data-still={!clips && !!layers}>
          {visible && (cover_id || (!clips && branch.board_preview)) ? (
            <ProjectCover
              space={{ owner, pid: project.id }}
              branch={branch}
              board={!clips}
              still={!clips && !!layers}
            />
          ) : (
            <Layers className="size-icon-lg" />
          )}
          {frames > 0 && <code>{timecode(frames)}</code>}
          {subhead && <span>{subhead}</span>}
        </div>
        <strong title={project.title}>{project.title}</strong>
        {note && (
          <small className="truncate text-fg-muted" dir="auto" title={note}>
            {note}
          </small>
        )}
      </Link>
      {project.branches.length > 1 && (
        <Select value={id} onValueChange={select}>
          <SelectTrigger aria-label={tx('otherBranch') + ' · ' + project.title}>
            <GitBranch className="size-icon-xs shrink-0" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {project.branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <div>
        <span>{tx('ts', { time: dateTime(branch.updated_at) })}</span>
        <span>{tx('vLabel', { n: head })}</span>
      </div>
    </article>
  )
}
