import { useEffect } from 'react'
import { Boxes, Layers, EyeOff, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { rig } from './character'
import { useText } from './common'
import { useSession, useDesk } from './session'
import { LayerRotation } from './layer-rotation'
import { Poster } from './media'
import './pose-bar.css'

type Puppet = NonNullable<ReturnType<typeof rig>>
export function PoseBar({
  skeleton,
  handset,
  sheet,
  setSheet,
}: {
  skeleton: Puppet
  handset: boolean
  sheet: boolean
  setSheet: (active: boolean) => void
}) {
  const tx = useText()
  const space = useSession()
  const { store } = space
  const selected = useDesk((s) => s.layer)
  const layer = [...skeleton.bones.values()].find((l) => l.id === selected)
  const locked = skeleton.options.some((o) => o.locked)
  const status = locked ? 'lanLock' : sheet ? 'lanPartsHint' : 'lanDifferent'
  return (
    <section className="cs-pose-bar" aria-label={tx('lanPose')}>
      <div className="cs-pose-row">
        <div className="cs-poses">
          {skeleton.options.map((o) => (
            <button
              type="button"
              key={o.name}
              aria-pressed={o.active}
              disabled={o.locked}
              aria-label={tx('lanApply', { pose: tx(o.label) })}
              onClick={() => {
                if (!o.active)
                  store.getState().edit((doc) => ({ document: o.apply(doc) }))
                setSheet(false)
              }}
            >
              <Poster space={space} asset={o.image} />
              <span>{tx(o.label)}</span>
            </button>
          ))}
        </div>
        <Button
          variant={sheet ? 'secondary' : 'outline'}
          size="sm"
          type="button"
          aria-pressed={sheet}
          aria-label={tx(sheet ? 'lanCompose' : 'lanSheet')}
          onClick={() => setSheet(!sheet)}
        >
          {sheet ? <Layers /> : <Boxes />}
          <span>{tx(sheet ? 'lanBoard' : 'lanParts')}</span>
        </Button>
      </div>
      {handset && layer && !sheet && !locked ? (
        <LayerRotation layer={layer} linked compact />
      ) : (
        <div className="cs-pose-tip" aria-live="polite">
          {locked && <Lock />}
          {!skeleton.options.some((o) => o.active) && (
            <strong>{tx('lanCustom')}</strong>
          )}
          {tx(status)}
        </div>
      )}
    </section>
  )
}

export function PartsSheet({
  skeleton,
  close,
}: {
  skeleton: Puppet
  close: () => void
}) {
  const tx = useText()
  const space = useSession()
  const selected = useDesk((s) => s.layer)
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  return (
    <section className="cs-parts-view" aria-label={tx('lanStack')}>
      {[...skeleton.bones.values()].map((layer, i) => {
        const asset = space.library.get(layer.asset_id!)!
        return (
          <button
            key={layer.id}
            type="button"
            aria-pressed={layer.id === selected}
            aria-label={tx('lanPick', { name: asset.name })}
            onClick={() => {
              space.store.setState({ layer: layer.id, group: null })
              space.store.getState().inspect('layers')
              close()
            }}
          >
            <div className="cs-texture">
              <Poster space={space} asset={asset} />
            </div>
            <span>
              <small>{String(i + 1).padStart(2, '0')}</small>
              <strong className="truncate">{asset.name}</strong>
              {!layer.visible && <EyeOff aria-label={tx('lanHidden')} />}
              {layer.locked && <Lock aria-label={tx('lock')} />}
            </span>
          </button>
        )
      })}
    </section>
  )
}
