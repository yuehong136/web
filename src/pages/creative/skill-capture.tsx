import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Check, Spline } from 'lucide-react'
import { experience, type CapturedMove } from '@/api/creative-experience'
import { type Asset, type Clip } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Problem, useText } from './common'
import { useSession } from './session'
import { useSetup } from './shoot-store'
import { makeEdition, pack, type EditSkill } from './skill-model'
import { Poster } from './media'
import { seconds } from './take-strip'
import type { Subject } from './direction'

export function inputPlate(
  source: Subject,
  result: CapturedMove,
  asset: Asset | undefined,
  size: [number, number],
): Subject | undefined {
  const { plate, frames } = result
  if (
    !source.clip ||
    !asset ||
    asset.id !== plate.asset_id ||
    asset.digest !== plate.digest ||
    asset.kind === 'audio' ||
    (asset.kind === 'video'
      ? plate.in_frame + frames > asset.properties.frames
      : plate.in_frame !== 0)
  )
    return
  return {
    ...source,
    crop: plate.crop,
    clip: {
      ...source.clip,
      frames,
      fit: plate.fit,
      in_frame: plate.in_frame,
      locked: false,
    },
    asset,
    size,
    start: 0,
    length: frames,
    locked: false,
  }
}

function Recovery({
  clip,
  asset,
  source,
  accept,
  blocked,
  busy,
}: {
  clip: Clip
  asset: Asset
  source: Subject
  accept: (s: EditSkill) => void
  blocked: boolean
  busy: boolean
}) {
  const space = useSession()
  const { owner, pid, library, caps, data } = space
  const tx = useText()
  const rid = data.revision.id
  const read = useQuery({
    queryKey: ['creative', owner, pid, 'camera-input', rid, clip.id, asset.id],
    queryFn: ({ signal }) => experience.capture(pid, rid, clip, asset, signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    enabled: !blocked,
  })
  if (blocked) return <output>{tx('xpDraftExists')}</output>
  if (read.isPending) return <output>{tx('loading')}</output>
  if (read.error)
    return (
      <Problem reason={read.error}>
        <Button size="sm" variant="outline" onClick={() => void read.refetch()}>
          {tx('retry')}
        </Button>
      </Problem>
    )
  const result = read.data
  const { frames, used, offset, camera } = result
  const plate = inputPlate(
    source,
    result,
    library.get(result.plate.asset_id),
    caps.formats[result.plate.format],
  )
  if (!plate) return <Problem reason="evidence_changed" />
  const first = camera.points[0]
  const last = camera.points[camera.points.length - 1]
  return (
    <>
      <div className="xp-source">
        <div className="xp-still" aria-hidden>
          <Poster asset={asset} space={space} />
        </div>
        <div>
          <strong>{source.name}</strong>
          <p>
            {tx('skDuration', { frames, secs: seconds(frames) })} ·{' '}
            {tx('xpPoints', { n: camera.points.length })}
          </p>
          <code>
            {first.zoom}% → {last.zoom}%
          </code>
        </div>
      </div>
      <div className="xp-cut">
        <div className="cs-line">
          <strong>{tx('xpInCut')}</strong>
          <code>
            {used} / {frames}
          </code>
        </div>
        <div aria-hidden className="xp-track">
          <span
            style={{
              marginInlineStart: (offset * 100) / frames + '%',
              width: (used * 100) / frames + '%',
            }}
          />
        </div>
        {used !== frames && (
          <p>{tx('xpTrimmed', { first: offset, last: offset + used - 1 })}</p>
        )}
      </div>
      <div className="xp-proofs">
        <p>
          <Check />
          {tx('xpReplaying', { frames })}
        </p>
        {!!camera.hold && (
          <p>
            <Check />
            {tx(
              camera.hold.edge === 'start' ? 'skLockedIn' : 'skLockedOut',
            )} ·{' '}
            {tx('skDuration', {
              frames: camera.hold.frames,
              secs: seconds(camera.hold.frames),
            })}
          </p>
        )}
        {result.controls && (
          <p>
            <Check />
            {[
              tx('xpAdjusted', { strength: result.controls.strength }),
              result.controls.reverse && tx('skReverse'),
              result.controls.mirror && tx('skMirror'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        {result.plate.crop !== 500 && (
          <p>
            <Check />
            {tx('xpSourceCrop', { value: result.plate.crop / 10 })}
          </p>
        )}
      </div>
      <Button
        disabled={busy}
        onClick={() =>
          accept({
            ...makeEdition(pack(tx('xpSeedName'), camera)),
            recovered: { plate, result },
          })
        }
      >
        <Spline />
        {tx('xpMakeDraft')}
        <ArrowRight />
      </Button>
    </>
  )
}

export function CaptureDialog({
  accept,
  close,
  blocked,
  busy,
}: {
  accept: (v: EditSkill) => void
  close: () => void
  blocked: boolean
  busy: boolean
}) {
  const tx = useText()
  const source = useSetup((s) => s.source)
  const { clip, asset } = source
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{tx('xpCapture')}</DialogTitle>
          <DialogDescription>{tx('xpCaptureHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="cs-form xp-dialog">
          {asset && clip ? (
            <Recovery
              asset={asset}
              clip={clip}
              source={source}
              accept={accept}
              blocked={blocked}
              busy={busy}
            />
          ) : (
            <Problem reason="skill_capture_unavailable" />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
