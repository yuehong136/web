import { useState } from 'react'
import type { RefObject } from 'react'
import { CircleAlert, CircleCheck, Clapperboard, Loader } from 'lucide-react'
import type { Scenes } from '@/api/creative-exchange'
import { Poster, useMedia } from '@/pages/creative/media'
import { useSession } from '@/pages/creative/session'
import { useText } from '@/pages/creative/common'
import { FPS, timecode, type Segment } from '@/pages/creative/timeline'
import type { Eligibility } from '@/pages/creative/stage/scene-package'

function Still({ part, title }: { part: Segment; title?: Scenes['title'] }) {
  const tx = useText()
  const space = useSession()
  const { asset, clip } = part
  const proxy = useMedia(space, asset?.kind === 'video' ? asset : undefined)
  return (
    <>
      {proxy.url ? (
        <video
          key={proxy.url}
          aria-label={part.shot.title}
          muted
          playsInline
          preload="auto"
          src={proxy.url}
          onLoadedMetadata={({ currentTarget: v }) => {
            v.currentTime =
              (clip.in_frame +
                (title ? clip.frames - 1 : Math.floor(clip.frames / 2))) /
              FPS
          }}
        />
      ) : asset ? (
        <Poster space={space} asset={asset} />
      ) : (
        <Clapperboard aria-label={tx('pgPackMissing')} />
      )}
      {title && (title.name || title.caption) && (
        <div className="pg-endcard" aria-label={tx('pgPackCreditView')}>
          <b>{title.name}</b>
          <i />
          <span>{title.caption}</span>
        </div>
      )}
    </>
  )
}

type Props = {
  shots: Segment[]
  selected: number
  select: (index: number) => void
  verified?: Eligibility[]
  title?: Scenes['title']
  file?: string
  film?: boolean
  player: RefObject<HTMLVideoElement | null>
}

export function DeliveryPreview({
  shots,
  selected,
  select,
  verified,
  title,
  file,
  film,
  player,
}: Props) {
  const tx = useText()
  const space = useSession()
  const part = shots[selected] ?? shots[0]
  const [clock, setClock] = useState(0)
  const frame = Math.min(clock, (shots.at(-1)?.end ?? 1) - 1)
  const active = film
    ? shots.findIndex((piece) => piece.start <= frame && frame < piece.end)
    : selected
  if (!part) return null
  return (
    <div className="pg-delivery-screen">
      <div
        className="pg-projector"
        data-format={space.data.revision.document.format}
      >
        {film ? (
          file ? (
            <video
              ref={player}
              src={file}
              aria-label={tx('pgPackMovie')}
              muted
              playsInline
              controls
              preload="auto"
              onTimeUpdate={({ currentTarget }) =>
                setClock(Math.floor(currentTarget.currentTime * FPS))
              }
              onSeeked={({ currentTarget }) =>
                setClock(Math.floor(currentTarget.currentTime * FPS))
              }
            />
          ) : (
            <output>{tx('pgMovieVerify')}</output>
          )
        ) : (
          <Still
            key={part.clip.id + (title ? 'title' : 'still')}
            part={part}
            title={title}
          />
        )}
      </div>
      <div className="pg-delivery-row">
        <span className="pg-ellip">
          {film
            ? (shots[active]?.shot.title ?? tx('pgPackMovie'))
            : title
              ? tx('pgPackCreditView')
              : part.shot.title}
        </span>
        <span className="tabular-nums">
          {timecode(
            film
              ? frame
              : title
                ? part.end - 1
                : part.start + Math.floor(part.clip.frames / 2),
          )}
        </span>
      </div>
      <ol className="pg-delivery-strip" aria-label={tx('pgPackClips')}>
        {shots.map((shot, i) => {
          const outcome = verified?.[i]
          const label = tx(film ? 'pgPackJump' : 'pgPackSelect', {
            n: i + 1,
            shot: shot.shot.title,
          })
          const status =
            outcome?.issue ?? (outcome?.id ? 'pgPackReady' : 'pgPackCheck')
          const Icon = outcome?.issue
            ? CircleAlert
            : outcome?.id
              ? CircleCheck
              : Loader
          return (
            <li key={shot.clip.id}>
              <button
                type="button"
                aria-current={active === i ? 'true' : undefined}
                data-invalid={!!outcome?.issue}
                aria-label={film ? label : label + ' · ' + tx(status)}
                title={label}
                className="focus-ring"
                onClick={() => {
                  if (film) {
                    if (player.current)
                      player.current.currentTime = shot.start / FPS
                  } else select(i)
                }}
              >
                <div className="pg-delivery-strip-still">
                  {shot.asset ? (
                    <Poster space={space} asset={shot.asset} />
                  ) : (
                    <Clapperboard />
                  )}
                </div>
                <span className="pg-ellip">
                  {String(i + 1).padStart(2, '0')} · {shot.shot.title}
                </span>
                <span>
                  {film ? (
                    timecode(shot.start)
                  ) : (
                    <>
                      <Icon aria-hidden="true" className="size-icon-xs" />
                      {tx(status)}
                    </>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
