import { lazy, Suspense, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRightLeft,
  Clapperboard,
  Download,
  FileArchive,
  FileImage,
  Play,
  MessagesSquare,
  Plus,
} from 'lucide-react'
import { download } from './download'
import { BoardFiles } from '@/pages/creative/board-files'
import { useSceneVersion } from './use-scene-version'
import { creative, newId } from '@/api/creative'
import { jobs, pending, type Receipt } from '@/api/creative-jobs'
import { Button } from '@/components/ui/button'
import { Problem, useText } from './common'
import { isDirty } from './desk'
import { useDesk, useSession, useJobs, useTimeline } from './session'
import { useImport, useActions } from './actions'
import { Poster, useObjectUrl } from './media'
import { Activity, SaveFirst, useRequest } from './receipts'
import { ReviewRoom } from './review-room'
import { indexCut, timecode } from './timeline'

const ExchangeDesk = lazy(() =>
  import('./exchange-desk').then((m) => ({ default: m.ExchangeDesk })),
)

function Rendered({ job }: { job: Receipt }) {
  const { owner, pid, library, store, caps } = useSession()
  const tx = useText()
  const [playing, set] = useState(false)
  const file = useQuery({
    queryKey: ['creative', owner, 'download', pid, job.id],
    queryFn: ({ signal }) =>
      job.scenes
        ? jobs.movie(pid, job, signal)
        : jobs.content(pid, job, signal),
    enabled: playing,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
    gcTime: 0,
  })
  const url = useObjectUrl(file.data)
  const { revision, past } = useSceneVersion(job.revision_id, playing)
  const items = useMemo(
    () =>
      playing && revision
        ? indexCut(revision.document, library).video
        : undefined,
    [revision, library, playing],
  )
  const save = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async () => {
      const blob = job.scenes
        ? await jobs.content(pid, job)
        : (file.data ?? (await jobs.content(pid, job)))
      download(
        blob,
        (job.scenes
          ? 'Cairvo-Studio-'
          : job.exchange
            ? 'Cairvo-Edit-'
            : 'Cairvo-') +
          job.id.slice(0, 8) +
          (job.kind === 'package' ? '.zip' : '.mp4'),
      )
    },
  })
  return (
    <>
      {playing && (
        <ReviewRoom
          name={tx(job.scenes ? 'pgPackMovie' : 'review')}
          revision={job.revision_id}
          items={items}
          note={
            revision &&
            [tx('vLabel', { n: revision.number }), revision.label].join(' · ')
          }
          source={url}
          file={'Cairvo-' + job.id.slice(0, 8)}
          close={() => set(false)}
          error={file.error ?? (revision ? null : past.error)}
          retry={() => {
            if (file.error) void file.refetch()
            if (past.error && !revision) void past.refetch()
          }}
        />
      )}
      <Problem reason={save.error} />
      <div className="cs-row">
        {(job.kind === 'review' || job.scenes) && (
          <Button
            variant="outline"
            size="sm"
            loading={file.isFetching}
            onClick={() => {
              store.setState({ playing: false })
              set(true)
            }}
          >
            <Play />
            {tx('openReview')}
          </Button>
        )}
        {job.kind === 'review' && caps.collaboration && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              store.setState({
                playing: false,
                mobile: null,
                reviewing: {
                  seed: { revision_id: job.revision_id, media_id: job.id },
                },
              })
            }
          >
            <MessagesSquare />
            {tx('rvScreenDesk')}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          loading={save.isPending}
          disabled={file.isFetching}
          onClick={() => save.mutate()}
        >
          <Download />
          {tx('download')}
        </Button>
      </div>
    </>
  )
}

function Snapshot({ direct = false }: { direct?: boolean }) {
  const tx = useText()
  const session = useSession()
  const { store, pid, data, caps } = session
  const format = useDesk((s) => s.doc.board.format)
  const base = useDesk((s) => s.base)
  const dirty = useDesk(isDirty)
  const transfer = useImport()
  const actions = useActions()
  const asset = data.assets.find(
    (a) => a.origin.kind === 'board' && a.origin.revision_id === base.id,
  )
  const original = useMutation({
    retry: false,
    mutationFn: async (id: string) => {
      const blob = await creative.content(pid, id, 'original')
      download(blob, 'Cairvo-v' + base.number + '.png')
    },
  })
  return (
    <section className="cs-form">
      <div className="cs-line">
        <strong>{tx('saveCanvas')}</strong>
        <code>{caps.formats[format].join(' × ')}</code>
      </div>
      <p className="cs-muted">{tx(direct ? 'stillHelp' : 'freezeHelp')}</p>
      {asset && !dirty ? (
        <>
          <div className="cs-preview">
            <Poster space={session} asset={asset} />
          </div>
          <div className="cs-row">
            <Button
              size="sm"
              variant="outline"
              loading={original.isPending}
              onClick={() => original.mutate(asset.id)}
            >
              <Download />
              {tx('imageDownload')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                store.getState().setView('cut')
                actions.append(asset)
              }}
            >
              <Plus />
              {tx('addToEdit')}
            </Button>
          </div>
        </>
      ) : (
        <Button
          variant={direct ? 'default' : 'outline'}
          disabled={dirty || transfer.isPending || original.isPending}
          loading={transfer.isPending}
          onClick={() =>
            transfer.mutate(
              [
                {
                  revision: base.id,
                  name: tx('canvasSnapshot', { n: base.number }),
                },
              ],
              {
                onSuccess: ([png]) => {
                  if (direct && png) original.mutate(png.id)
                },
              },
            )
          }
        >
          <FileImage />
          {tx(direct ? 'canvasPng' : 'freeze')}
        </Button>
      )}
      <Problem reason={original.error ?? transfer.error} />
      {!session.sharedBranch &&
        !!caps.board_exports?.length &&
        !!base.document.board.layers.length && (
          <BoardFiles
            key={base.id}
            base={base}
            disabled={dirty || transfer.isPending || original.isPending}
          />
        )}
    </section>
  )
}
function RenderOptions() {
  const tx = useText()
  const { caps, store, sharedBranch } = useSession()
  const [external, open] = useState(false)
  const { length } = useTimeline()
  const dirty = useDesk(isDirty)
  const base = useDesk((s) => s.base)
  const active = useJobs()
  const submit = useRequest()
  if (!length || !caps.media)
    return (
      <p className="cs-muted">{tx(!length ? 'noCut' : 'media_unavailable')}</p>
    )
  return (
    <section className="cs-form">
      <strong>
        {tx('newDelivery')} · {timecode(length)}
      </strong>
      {caps.collaboration && !sharedBranch && !!base.document.clips.length && (
        <>
          <Button
            variant="outline"
            className="cs-choice items-start justify-start p-space-md text-left whitespace-normal"
            disabled={dirty}
            onClick={() => {
              store.setState({ playing: false, failure: null })
              open(true)
            }}
          >
            <ArrowRightLeft />
            <span>
              {tx('exTitle')}
              <span className="cs-muted">{tx('exHelp')}</span>
            </span>
          </Button>
          {external && (
            <Suspense fallback={<output>{tx('loading')}</output>}>
              <ExchangeDesk key={base.id} close={() => open(false)} />
            </Suspense>
          )}
        </>
      )}
      {(['review', 'package'] as const).map((kind) => {
        const Icon = kind === 'review' ? Clapperboard : FileArchive
        return (
          <Button
            className="cs-choice items-start justify-start p-space-md text-left whitespace-normal"
            key={kind}
            variant="outline"
            disabled={
              dirty ||
              active.isLoading ||
              submit.isPending ||
              active.data?.some((j) => j.kind === kind && pending(j))
            }
            onClick={() =>
              submit.mutate({
                kind,
                key: newId(),
                body: { revision_id: base.id },
              })
            }
          >
            <Icon />
            <span>
              {tx(kind)}
              <span className="cs-muted">
                {tx(kind === 'package' ? 'packageHelp' : 'reviewHelp')}
              </span>
            </span>
          </Button>
        )
      })}
      <Problem reason={submit.error} />
    </section>
  )
}
export function Deliver({ save }: { save: () => void }) {
  const { caps } = useSession()
  const board = useDesk((s) => s.view === 'board')
  const doc = useDesk((s) => s.doc)
  const tx = useText()
  const number = useDesk((s) => s.base.number)
  const stillOnly = board && !doc.clips.length && !doc.audio.length
  return (
    <div className="cs-form">
      <div className="cs-line">
        <strong>{tx('vLabel', { n: number })}</strong>
        {!stillOnly && (
          <code>
            {caps.formats[doc.format].join(' × ')} ·{' '}
            {tx('fpsValue', { n: caps.fps })}
          </code>
        )}
      </div>
      <SaveFirst save={save} />
      {board && <Snapshot direct={stillOnly} />}
      {!stillOnly && <RenderOptions />}
      {!board && !!doc.board.layers.length && <Snapshot />}
      <Activity>{(job) => <Rendered job={job} />}</Activity>
    </div>
  )
}
