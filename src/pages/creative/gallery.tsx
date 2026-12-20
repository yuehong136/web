import { useState } from 'react'
import { ArrowLeft, ChevronRight, Play } from 'lucide-react'
import type { VideoJob } from '@/api/videos'
import type { ArtworkDetail } from '@/api/image-artworks'
import {
  useArtworkSupport,
  useVersions,
  useWorks,
  useWork,
} from '@/hooks/use-artwork-request'
import { useVideoHistory, useVideoContent } from '@/hooks/use-video-request'
import { useImageGallery } from '@/hooks/use-image-generation-request'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Button } from '@/components/ui/button'
import { dateTime, useText, Problem } from './common'
import { BatchPictures, CopyActions, PictureFile } from './take-media'

function More({
  query,
  empty,
}: {
  query: {
    error: unknown
    isLoading: boolean
    hasNextPage: boolean
    isFetchingNextPage: boolean
    fetchNextPage: () => Promise<unknown>
  }
  empty: boolean
}) {
  const tx = useText()
  if (query.isLoading) return <output>{tx('loading')}</output>
  return (
    <>
      <Problem reason={query.error} />
      {empty && !query.error && <span>{tx('emptyPersonal')}</span>}
      {query.hasNextPage && (
        <Button
          size="sm"
          variant="outline"
          loading={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {tx('more')}
        </Button>
      )}
    </>
  )
}
function Generations() {
  const list = useImageGallery()
  const items =
    list.data?.pages.flatMap((p) => p.items).filter((b) => b.images.length) ??
    []
  return (
    <>
      {items.map((b) => (
        <section key={b.id} className="cs-receipt">
          <strong>{b.model_name}</strong>
          <span className="cs-muted">{dateTime(b.created_at)}</span>
          <BatchPictures batch={b} />
        </section>
      ))}
      <More query={list} empty={!items.length} />
    </>
  )
}
function Movie({ job }: { job: VideoJob }) {
  const tx = useText()
  const [play, set] = useState(false)
  const result = useVideoContent(job, play)
  const name = job.model + ' · ' + job.id.slice(0, 7)
  return (
    <section className="cs-receipt">
      <strong>{name}</strong>
      <span className="cs-muted">
        {job.size} · {tx('seconds', { n: job.seconds })}
      </span>
      {result.url ? (
        <video
          className="w-full"
          aria-label={name}
          src={result.url}
          controls
          muted
          playsInline
        />
      ) : (
        <Button
          variant="ghost"
          size="sm"
          loading={play && !result.error}
          onClick={() => (result.error ? void result.retry() : set(true))}
        >
          <Play />
          {tx(result.error ? 'retry' : 'play')}
        </Button>
      )}
      <CopyActions
        source={{ kind: 'video', name, source_id: job.id, file_id: job.id }}
      />
    </section>
  )
}
function Movies() {
  const list = useVideoHistory()
  const items =
    list.data?.pages
      .flatMap((p) => p.items)
      .filter((v) => v.status === 'succeeded') ?? []
  const tx = useText()
  return (
    <>
      {!items.length && !list.isLoading && !list.error && (
        <p className="cs-muted">{tx('noVideoJobs')}</p>
      )}
      {items.map((job) => (
        <Movie job={job} key={job.id} />
      ))}
      <More query={list} empty={false} />
    </>
  )
}
function ChooseVersion({ work }: { work: ArtworkDetail }) {
  const tx = useText()
  const versions = useVersions(work)
  return (
    <>
      <p className="cs-muted">{tx('workRender')}</p>
      {versions.items.map((v) => {
        const name = tx('chapTitle', { name: work.title, n: v.number })
        return (
          <section className="cs-receipt" key={v.id}>
            <strong>{name}</strong>
            <div className="cs-muted">{dateTime(v.created_at)}</div>
            <PictureFile id={v.thumbnail_file_id ?? v.file_id} title={name} />
            <CopyActions
              source={{
                kind: 'artwork',
                name,
                source_id: work.id,
                file_id: v.id,
              }}
            />
          </section>
        )
      })}
      <More query={versions} empty={!versions.items.length} />
    </>
  )
}
function Versions({ id }: { id: string }) {
  const result = useWork(id)
  const tx = useText()
  return result.data ? (
    <ChooseVersion work={result.data} />
  ) : result.error ? (
    <Problem reason={result.error} />
  ) : (
    <output>{tx('loading')}</output>
  )
}
function Works() {
  const list = useWorks({})
  const [work, choose] = useState('')
  const tx = useText()
  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  if (work)
    return (
      <>
        <Button variant="ghost" size="sm" onClick={() => choose('')}>
          <ArrowLeft />
          {tx('artworks')}
        </Button>
        <Versions id={work} />
      </>
    )
  return (
    <>
      {items.map((w) => (
        <div key={w.id} className="cs-receipt">
          <PictureFile
            title={w.title}
            id={w.thumbnail_file_id ?? w.cover_file_id}
          />
          <strong>{w.title}</strong>
          <Button
            variant="outline"
            size="sm"
            disabled={!w.version_count}
            onClick={() => choose(w.id)}
          >
            {tx('workVersions')} · {w.version_count}
            <ChevronRight />
          </Button>
        </div>
      ))}
      <More query={list} empty={!items.length} />
    </>
  )
}

type Mode = 'batches' | 'artworks' | 'videos'
export function Gallery() {
  const tx = useText()
  const [mode, choose] = useState<Mode>('batches')
  const caps = useArtworkSupport()
  const works = !!caps.data?.render_formats.length
  const tabs: Mode[] = works
    ? ['batches', 'artworks', 'videos']
    : ['batches', 'videos']
  return (
    <div className="cs-form">
      <SegmentedControl
        size="sm"
        aria-label={tx('personal')}
        value={mode}
        onValueChange={choose}
        options={tabs.map((value) => ({ value, label: tx(value) }))}
      />
      <span className="cs-muted">{tx('copyHelp')}</span>
      {mode === 'artworks' && works ? (
        <Works />
      ) : mode === 'videos' ? (
        <Movies />
      ) : (
        <Generations />
      )}
    </div>
  )
}
