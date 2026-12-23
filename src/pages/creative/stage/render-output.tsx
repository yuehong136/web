import { verifyDirection } from '@/pages/creative/stage/direction'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Check, Download, FileBox } from 'lucide-react'
import { jobs, type Receipt } from '@/api/creative-jobs'
import { matchesPerformance, matchesChecksum } from '@/api/creative-checksum'
import { Button } from '@/components/ui/button'
import { useSession } from '@/pages/creative/session'
import { useObjectUrl } from '@/pages/creative/media'
import { download } from '@/pages/creative/download'
import { Problem, useText } from '@/pages/creative/common'
import { EditError } from '@/pages/creative/timeline'
import type { Stage } from '@/pages/creative/stage/use-stage'

export function RenderOutput({ s, job }: { s: Stage; job: Receipt }) {
  const { pid, owner, assets, data } = useSession()
  const tx = useText()
  const bake = job.bake!
  const key = ['creative', owner, pid, 'production', job.id, bake.movie_sha256]
  const movie = useQuery({
    queryKey: [...key, 'play'],
    queryFn: ({ signal }) => jobs.movie(pid, job, signal),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const file = useObjectUrl(movie.data)
  const detail = useQuery({
    queryKey: [...key, 'take', bake.source],
    queryFn: async ({ signal }) => {
      const v = await jobs.get(pid, job.id, signal)
      if (
        v.state !== 'complete' ||
        v.clip_id !== job.clip_id ||
        v.revision_id !== job.revision_id ||
        !v.source ||
        v.bake?.source !== bake.source ||
        v.bake.movie_sha256 !== bake.movie_sha256 ||
        !(await matchesPerformance(v.source, bake.source))
      )
        throw new EditError('performance_changed')
      return v.source
    },
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const compatible = useQuery({
    queryKey: [...key, 'matches', bake.source, s.take],
    queryFn: () => matchesPerformance(s.take, bake.source),
    staleTime: Infinity,
    gcTime: 0,
  })
  const restore = useQuery({
    queryKey: [
      ...key,
      'restore',
      s.current,
      data.revision.id,
      bake.plan_id,
      s.source?.asset,
    ],
    enabled: !!(
      bake.plan_id &&
      !s.active &&
      compatible.data === false &&
      job.revision_id === data.revision.id &&
      detail.data
    ),
    queryFn: async ({ signal }) => {
      const original = await jobs.get(pid, bake.plan_id!, signal)
      if (
        !original.directive ||
        original.directive.tool === 'draft_motion' ||
        original.directive.approval !== bake.source ||
        original.directive.asset !== s.source?.asset ||
        original.directive.digest !== bake.mcp?.digest
      )
        return null
      const draft = await verifyDirection(
        original,
        s.current,
        s.id,
        data.revision.id,
      )
      return draft ? { id: s.id, job: original, basis: s.current, draft } : null
    },
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const keep = useMutation({
    mutationFn: async () => {
      const title =
        s.subject.shot.title.slice(0, 90).trim() || tx('pgStageVideo')
      if (!detail.data || job.clip_id !== s.id || !compatible.data || s.locked)
        throw new EditError('performance_changed')
      return jobs.keep(pid, job, title)
    },
    retry: false,
    gcTime: 0,
  })
  const archive = useMutation({
    mutationFn: async () => {
      const kit = await jobs.content(pid, job)
      if (!job.sha256 || !(await matchesChecksum(kit, job.sha256)))
        throw new EditError('media_offline')
      return kit
    },
    retry: false,
    gcTime: 0,
  })
  const current =
    s.subject.asset?.origin.kind === 'performance' &&
    s.subject.asset.origin.source_id === job.id
  const okay = !!(
    detail.data &&
    movie.data &&
    compatible.data &&
    job.clip_id === s.id
  )
  const filename = 'Studio-' + s.id.slice(0, 6) + '-' + job.id.slice(0, 8)
  return (
    <>
      {file ? (
        <video
          className="pg-film"
          aria-label={tx('pgStageVideo')}
          src={file}
          controls
          playsInline
          muted
          preload="auto"
        />
      ) : movie.isLoading ? (
        <output>{tx('pgMovieVerify')}</output>
      ) : null}
      <Problem
        reason={detail.error ?? movie.error ?? keep.error ?? archive.error}
      />
      {detail.isError || movie.isError ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            if (detail.isError) void detail.refetch()
            if (movie.isError) void movie.refetch()
          }}
        >
          {tx('retry')}
        </Button>
      ) : null}
      {current ? (
        <Button variant="outline" size="sm" onClick={s.back}>
          <ArrowLeft />
          {tx('pgToTimeline')}
        </Button>
      ) : (
        <Button
          size="sm"
          disabled={!okay || s.locked}
          loading={keep.isPending}
          onClick={() => {
            s.pause()
            const take = detail.data
            if (!take || !okay) return
            keep.mutate(undefined, {
              onSuccess: (asset) => {
                assets([asset])
                s.apply(take, asset)
              },
            })
          }}
        >
          <Check />
          {tx('pgUseShot')}
        </Button>
      )}
      {!current && compatible.data === false && (
        <>
          {restore.data && !s.active && !s.locked ? (
            <>
              <p className="pg-help">{tx('pgLinked')}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (restore.data) s.preview(restore.data)
                }}
              >
                {tx('pgRestore')}
              </Button>
            </>
          ) : (
            <p className="pg-help">
              {tx(restore.isLoading ? 'loading' : 'pgDrift')}
            </p>
          )}
          <Problem reason={restore.error} />
        </>
      )}
      <div className="pg-row pg-offer">
        <Button
          size="sm"
          variant="outline"
          disabled={!movie.data}
          onClick={() => movie.data && download(movie.data, filename + '.mp4')}
        >
          <Download />
          {tx('pgDownload')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          loading={archive.isPending}
          onClick={() =>
            archive.mutate(undefined, {
              onSuccess: (blob) => {
                download(blob, filename + '.zip')
                archive.reset()
              },
            })
          }
        >
          <FileBox />
          {tx('pgZip')}
        </Button>
      </div>
    </>
  )
}
