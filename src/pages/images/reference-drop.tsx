import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlert, ImagePlus } from 'lucide-react'
import type { HeldPicture } from '@/pages/images/artwork'
import type { Drawing } from '@/pages/images/use-drawing'

/**
 * Covers the composer while a picture is dragged out of the gallery and adds
 * it as a reference, like the button under the picture does. Says why when
 * that is not possible.
 */
export function ReferenceDrop({
  drawing,
  held,
  release,
}: {
  drawing: Pick<Drawing, 'refs' | 'max' | 'disabled' | 'add'>
  held: HeldPicture
  release: () => void
}) {
  const { t } = useTranslation()
  const [over, setOver] = useState(false)
  const { refs, max, disabled, add } = drawing
  const refusal = !max
    ? 'noReferences'
    : refs.includes(held.id)
      ? 'attached'
      : refs.length >= max
        ? 'limit'
        : undefined
  const accepts = !refusal && !disabled
  const Icon = refusal ? CircleAlert : ImagePlus
  return (
    <div
      className="drawing-reference-drop"
      data-over={over}
      data-refused={!!refusal}
      onDragOver={(event) => {
        event.dataTransfer.dropEffect = accepts ? 'copy' : 'none'
        if (accepts) event.preventDefault()
        setOver(accepts)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        release()
        if (accepts) add([held.id], held.origin)
      }}
      // Pointer events pause during a drag. If one arrives, the drag ended
      // without telling its source, which may have left the gallery.
      onPointerMove={release}
    >
      <Icon className="size-icon-md" aria-hidden />
      {t('studio.images.' + (refusal ?? (over ? 'drop' : 'dropReference')), {
        max,
      })}
    </div>
  )
}
