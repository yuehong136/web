import { ArrowRightLeft, Check, ImageOff, LibraryBig, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Reference } from '@/api/creative-document'
import type { ImageBatch } from '@/api/image-generations'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useActions, useImport } from './actions'
import { Problem, useText } from './common'
import { useVisible } from './media'
import { useDesk, useSession, useTimeline } from './session'

export function PictureFile({
  id,
  title,
}: {
  id?: string | null
  title: string
}) {
  const { ref, visible } = useVisible<HTMLDivElement>()
  const { objectUrl, error } = useDocumentImage(
    id && visible ? { kind: 'runtime', fileId: id } : null,
  )
  const tx = useText()
  return (
    <div className="cs-preview" ref={ref}>
      {objectUrl ? (
        <img alt={title} src={objectUrl} decoding="async" />
      ) : error || !id ? (
        <ImageOff aria-label={tx('media_offline')} />
      ) : (
        <span>{tx('busy')}</span>
      )}
    </div>
  )
}

export function CopyActions({ source }: { source: Reference }) {
  const tx = useText()
  const { data } = useSession()
  const actions = useActions()
  const transfer = useImport()
  const exists = data.assets.find(
    (a) =>
      a.origin.kind === source.kind &&
      a.origin.source_id === source.source_id &&
      a.origin.file_id === source.file_id,
  )
  const view = useDesk((s) => s.view)
  const focus = useDesk((s) => s.focus)
  const timeline = useTimeline()
  const layer = useDesk((s) => s.doc.board.layers.find((l) => l.id === s.layer))
  const selected = timeline.positions.get(focus)
  const image = source.kind !== 'video'
  const canSwap =
    view === 'board'
      ? image &&
        layer?.kind === 'image' &&
        !layer.locked &&
        (!exists || layer.asset_id !== exists.id)
      : !!selected &&
        !selected.clip.locked &&
        (!exists || selected.asset?.id !== exists.id)
  const copy = {
    ...source,
    name:
      Array.from(source.name.trim()).slice(0, 120).join('') || tx('newVisual'),
  }
  return (
    <>
      <Problem reason={transfer.error} />
      {exists ? (
        <>
          <span className="cs-check cs-muted">
            <Check className="size-icon-xs" />
            {tx('copied')}
          </span>
          <div className="cs-row">
            {canSwap && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => actions.audition(exists)}
              >
                <ArrowRightLeft />
                {tx('swap')}
              </Button>
            )}
            <Button size="sm" onClick={() => actions.append(exists)}>
              <Plus />
              {tx(image && view === 'board' ? 'place' : 'addToEdit')}
            </Button>
          </div>
        </>
      ) : (
        <Button
          size="sm"
          variant="outline"
          loading={transfer.isPending}
          onClick={() => transfer.mutate([{ copy }])}
        >
          <LibraryBig />
          {tx('copyMedia')}
        </Button>
      )}
    </>
  )
}
export function BatchPictures({ batch }: { batch: ImageBatch }) {
  const tx = useText()
  return (
    <>
      {batch.images.map((pic, i) => {
        const name =
          batch.model_name +
          ' · ' +
          tx('visualOutput', { n: i + 1 }) +
          ' · ' +
          pic.id.slice(0, 5)
        return (
          <div key={pic.id} className="cs-form">
            <PictureFile id={pic.id} title={name} />
            <CopyActions
              source={{
                kind: 'gallery',
                source_id: batch.id,
                file_id: pic.id,
                name,
              }}
            />
          </div>
        )
      })}
    </>
  )
}
