import { RotateCcw } from 'lucide-react'
import type { Layer } from '@/api/creative-document'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { centre } from './board-geometry'
import { poseChange } from './character-motion'
import { Tool, useText } from './common'
import { useDesk, useSession } from './session'

export function LayerRotation({
  layer,
  linked,
  compact,
}: {
  layer: Layer
  linked: boolean
  compact?: boolean
}) {
  const tx = useText()
  const { store, caps, library } = useSession()
  const link = useDesk((s) => s.linkParts)
  const pivot = layer.pivot ?? centre
  const group = layer.id + '-turn'
  const change = (angle: number) =>
    poseChange(
      store.getState(),
      library,
      caps.formats[store.getState().doc.board.format],
      layer.id,
      { pivot: { ...pivot, angle } },
      group,
    )
  return (
    <div className="cs-rotation" data-inline={compact}>
      <div className="cs-pivot">
        <strong className="truncate">
          {compact && layer.asset_id
            ? library.get(layer.asset_id)?.name
            : tx('lanRotate')}{' '}
          {pivot.angle}°
        </strong>
        <Tool
          label={tx('lanReset')}
          disabled={layer.locked || !pivot.angle}
          onClick={() => {
            change(0)
            store.setState({ group: null })
          }}
        >
          <RotateCcw />
        </Tool>
      </div>
      <Slider
        min={-180}
        max={180}
        step={1}
        aria-label={tx('lanRotate')}
        aria-valuetext={pivot.angle + '°'}
        value={[pivot.angle]}
        disabled={layer.locked}
        onValueChange={([n]) => change(n)}
        onValueCommit={() => store.setState({ group: null })}
      />
      {linked && (
        <div className="cs-pivot">
          <span>{tx('lanFollow')}</span>
          <Switch
            size="sm"
            aria-label={tx('lanFollow')}
            title={tx(link ? 'lanFollowOn' : 'lanFollowOff')}
            checked={link}
            onCheckedChange={(checked) =>
              store.setState({ linkParts: checked, group: null })
            }
          />
        </div>
      )}
    </div>
  )
}
