import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import { useDocumentImage } from '@/hooks/use-document-image'
import type { LayerLayout } from '@/pages/images/layer-layout'

function LayerControl({
  layer,
  layout,
  canvas,
}: {
  layer: LayerLayout['layers'][number]
  layout: LayerLayout
  canvas: HTMLDivElement
}) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(true)
  const [decoded, setDecoded] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const image = useDocumentImage({ kind: 'runtime', fileId: layer.id })
  const name = layer.z
    ? t('studio.images.layerIndex', { index: layer.z })
    : t('studio.images.layerBase')
  const error = invalid || !!image.error
  return (
    <>
      {image.objectUrl &&
        createPortal(
          <img
            src={image.objectUrl}
            alt={name}
            draggable={false}
            hidden={!visible || !decoded}
            onLoad={({ currentTarget }) => {
              if (
                currentTarget.naturalWidth === layer.sourceWidth &&
                currentTarget.naturalHeight === layer.sourceHeight
              )
                setDecoded(true)
              else setInvalid(true)
            }}
            onError={() => setInvalid(true)}
            style={{
              position: 'absolute',
              left: (layer.left / layout.width) * 100 + '%',
              top: (layer.top / layout.height) * 100 + '%',
              width: (layer.width / layout.width) * 100 + '%',
              height: (layer.height / layout.height) * 100 + '%',
              zIndex: layer.z,
            }}
          />,
          canvas,
        )}
      <Button
        type="button"
        size="sm"
        aria-label={name}
        aria-pressed={visible && !error}
        disabled={error}
        loading={!decoded && !error}
        variant={visible ? 'secondary' : 'ghost'}
        onClick={() => setVisible(!visible)}
      >
        {decoded && (visible ? <Eye /> : <EyeOff />)}
        {name}
        {error && (
          <span role="alert">{t('common.documentImage.unavailable')}</span>
        )}
      </Button>
    </>
  )
}

export function LayerStack({ layout }: { layout: LayerLayout }) {
  const { t } = useTranslation()
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null)
  const ratio = layout.width / layout.height
  return (
    <>
      <div className="drawing-preview-viewport grid place-items-center">
        <div
          className="drawing-transparency relative"
          ref={setCanvas}
          style={{
            isolation: 'isolate',
            width: 'min(100cqw, ' + ratio * 100 + 'cqh)',
            aspectRatio: ratio,
          }}
        />
      </div>
      <p className="text-xs text-fg-muted">
        {layout.width} × {layout.height} · {t('studio.images.stackHint')}
      </p>
      <fieldset
        className="flex min-w-0 flex-wrap gap-space-xs"
        aria-label={t('studio.images.stack')}
      >
        {canvas &&
          layout.layers.map((layer) => (
            <LayerControl
              key={layer.id}
              layer={layer}
              layout={layout}
              canvas={canvas}
            />
          ))}
      </fieldset>
    </>
  )
}
