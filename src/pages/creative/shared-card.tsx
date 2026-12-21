import { skipToken, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Film,
  Frame,
  GitBranch,
  MessageCircle,
  Pencil,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { teams, teamKeys, type SharedItem } from '@/api/creative-team'
import { ROUTES } from '@/constants'
import { useText } from './common'
import { useObjectUrl, useVisible } from './media'
import { reviewStatus } from './screening-model'
import { roleHelp, roleName } from './team-panel'
import { timecode } from './timeline'

type Props = { owner: string; entry: SharedItem }

function Cover({ owner, entry }: Props) {
  const { project, branch, screening } = entry
  const { ref, visible } = useVisible<HTMLSpanElement>()
  const preview = useQuery({
    queryKey: [
      ...teamKeys.inbox(owner),
      project.id,
      branch.id,
      screening?.id,
      'poster',
    ],
    queryFn: screening?.poster
      ? ({ signal }) =>
          teams.poster(
            { owner, pid: project.id, bid: branch.id },
            screening.id,
            signal,
          )
      : skipToken,
    enabled: visible && !!screening?.poster,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const image = useObjectUrl(preview.data)
  const tx = useText()
  const video = screening?.kind === 'review'
  const Icon = screening ? (video ? Film : Frame) : GitBranch
  return (
    <span ref={ref} className="tm-cover">
      {image ? (
        <img src={image} alt="" decoding="async" draggable={false} />
      ) : (
        <Icon className="tm-placeholder" />
      )}
      {screening && (
        <span className="tm-cover-type">
          <Icon />
          {tx(video ? 'rvVideo' : 'rvBoard')} ·{' '}
          {tx('vLabel', { n: screening.number })}
        </span>
      )}
      {screening && video && <code>{timecode(screening.frames)}</code>}
      {!screening && <span className="tm-cover-type">{tx('rvEmpty')}</span>}
    </span>
  )
}
export function SharedCard({ owner, entry }: Props) {
  const { project, branch, author, role, screening } = entry
  const tx = useText()
  const url =
    ROUTES.CREATIVE + '/' + project.id + '?branch=' + branch.id + '&team=1'
  const edit = role === 'editor'
  const defaultTitle =
    screening &&
    [
      project.title,
      tx('vLabel', { n: screening.number }),
      tx(screening.kind === 'board' ? 'board' : 'cut'),
    ].join(' · ')
  return (
    <article className="tm-card">
      <Link
        className="tm-open"
        to={screening ? url + '&review=' + screening.id : url}
      >
        <Cover owner={owner} entry={entry} />
        <span className="tm-card-data">
          <span className="tm-card-row">
            <strong title={project.title}>{project.title}</strong>
            {screening && (
              <span className="tm-stage" data-state={screening.state}>
                {tx(reviewStatus[screening.state])}
              </span>
            )}
          </span>
          {screening && screening.title !== defaultTitle && (
            <span className="tm-cut-name" title={screening.title}>
              {screening.title}
            </span>
          )}
          <span className="tm-card-row">
            <GitBranch />
            <b title={branch.title}>{branch.title}</b>
            <span>{tx('tmBranchVersion', { n: branch.head })}</span>
          </span>
          <span className="tm-card-row">
            <span>{tx(roleName[role])}</span> ·{' '}
            <span className="tm-shared-by" title={author}>
              {tx('tmOwner', { name: author })}
            </span>
          </span>
          <span className="tm-role-info">{tx(roleHelp[role])}</span>
        </span>
        <span className="tm-card-action">
          {screening && screening.open > 0 && (
            <span className="tm-unresolved">
              <MessageCircle />
              {tx('rvPending', { n: screening.open })}
            </span>
          )}
          <span>
            {tx(
              screening
                ? 'tmViewScreen'
                : edit
                  ? 'tmEnterEdit'
                  : 'rvScreenDesk',
            )}
            <ArrowRight />
          </span>
        </span>
      </Link>
      {edit && screening && (
        <Link className="tm-enter" to={url}>
          <Pencil />
          {tx('tmEnterEdit')} · {tx('vLabel', { n: branch.head })}
        </Link>
      )}
    </article>
  )
}
