import { useState } from 'react'
import { newId } from '@/api/creative'
import { ArrowRightLeft, Check, ImageOff, LibraryBig, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Reference } from '@/api/creative-document'
import type { ImageBatch } from '@/api/image-generations'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useActions, useImport } from './actions'
import { Problem, useText } from './common'
import { swapIssue } from './timeline'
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
  const { data, store } = useSession()
  const [key] = useState(newId)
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
        layer.visible &&
        !layer.locked &&
        (!exists || layer.asset_id !== exists.id)
      : !!selected &&
        !selected.clip.locked &&
        (!exists || !swapIssue(selected, exists))
  const copy = {
    ...source,
    name:
      Array.from(source.name.trim()).slice(0, 120).join('') || tx('newVisual'),
  }
  function bringIn(preview: boolean) {
    const started = store.getState()
    const target = view === 'board' ? layer?.id : selected?.clip.id
    transfer.mutate([{ copy, key }], {
      onSuccess: ([asset]) => {
        // A large copy may finish after the editor has picked a different shot.
        // Keep the media in the library without interrupting the new operation.
        const now = store.getState()
        if (
          !preview ||
          !target ||
          !asset ||
          now.trial ||
          now.committing ||
          now.doc !== started.doc ||
          now.view !== view ||
          now.right !== started.right ||
          now.mobile !== started.mobile ||
          (view === 'board' ? now.layer : now.focus) !== target
        )
          return
        actions.audition(asset, target)
      },
    })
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
        <div className="cs-row">
          <Button
            size="sm"
            variant="outline"
            disabled={transfer.isPending}
            onClick={() => bringIn(false)}
          >
            <LibraryBig />
            {tx('copyMedia')}
          </Button>
          {canSwap && (
            <Button
              size="sm"
              disabled={transfer.isPending}
              onClick={() => bringIn(true)}
            >
              <ArrowRightLeft />
              {tx('copyAndTry')}
            </Button>
          )}
          {transfer.isPending && (
            <output className="cs-muted">{tx('importing')}</output>
          )}
        </div>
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
