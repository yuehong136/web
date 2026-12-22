import { type CSSProperties } from 'react'
import type { Asset } from '@/api/creative-document'
import { useText } from './common'
import { Missing, useMedia } from './media'
import { useSession } from './session'
import { SyncedVideo } from './transport'
import './preview-picture.css'

export function Picture({
  asset,
  frame,
  fit = 'contain',
  playing = false,
  transform,
  crop = 500,
}: {
  asset?: Asset
  frame: number
  fit?: 'cover' | 'contain'
  playing?: boolean
  transform?: CSSProperties
  crop?: number
}) {
  const session = useSession(),
    tx = useText()
  const { url, isError } = useMedia(session, asset)
  if (!asset || isError) return <Missing />
  if (!url) return <output>{tx('busy')}</output>
  return (
    <div className="cs-take-base" style={transform}>
      {asset.kind === 'video' ? (
        <SyncedVideo
          key={asset.id}
          frame={frame}
          url={url}
          fit={fit}
          crop={crop}
          playing={playing}
        />
      ) : (
        <img
          draggable={false}
          style={{
            objectFit: fit,
            objectPosition: crop / 10 + '% ' + crop / 10 + '%',
          }}
          src={url}
          alt={asset.name}
        />
      )}
    </div>
  )
}
