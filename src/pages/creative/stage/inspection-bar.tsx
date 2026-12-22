import type { RefObject } from 'react'
import { isHand, propHidden, digits } from '@/pages/creative/stage/inspection'
import {
  Ruler,
  EyeOff,
  Eye,
  ScanSearch,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { joints } from '@/api/creative-performance'
import { Tool, useText } from '@/pages/creative/common'
import { jointName } from '@/pages/creative/stage/axes'
import { Menu } from '@/pages/creative/stage/fields'
import type { Stage } from '@/pages/creative/stage/use-stage'
import './hand-gauge.css'

const steps = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]
export function InspectionBar({ s }: { s: Stage }) {
  const tx = useText()
  const detail = s.detail
  if (!detail) return null
  const index = steps.indexOf(detail.zoom)
  const { gauge } = detail
  const hidden = propHidden(detail)
  return (
    <>
      <ScanSearch />
      <span className="pg-linked">{tx('pgSynchronized')}</span>
      <Menu
        label={tx('pgJointView')}
        value={detail.joint}
        items={joints}
        onChange={(joint) =>
          s.magnify({
            ...detail,
            joint,
            gauge: isHand(joint) ? gauge : undefined,
          })
        }
        format={(key) => tx(jointName(key))}
      />
      {isHand(detail.joint) && (
        <Tool
          label={tx('pgHandGauge')}
          active={!!gauge}
          onClick={() =>
            s.magnify({
              ...detail,
              gauge: gauge
                ? undefined
                : { finger: 'Thumb', bones: true, showProp: false },
            })
          }
        >
          <Ruler />
        </Tool>
      )}
      <Tool
        label={tx('pgWider')}
        disabled={index <= 0}
        onClick={() => s.magnify({ ...detail, zoom: steps[index - 1] })}
      >
        <ZoomOut />
      </Tool>
      <span>{detail.zoom}×</span>
      <Tool
        label={tx('pgCloser')}
        disabled={index >= steps.length - 1}
        onClick={() => s.magnify({ ...detail, zoom: steps[index + 1] })}
      >
        <ZoomIn />
      </Tool>
      {s.take.prop !== 'off' && (
        <Tool
          label={tx(hidden ? 'pgRevealProp' : 'pgIsolate')}
          active={hidden}
          onClick={() =>
            s.magnify(
              gauge
                ? { ...detail, gauge: { ...gauge, showProp: hidden } }
                : { ...detail, hideProp: !detail.hideProp },
            )
          }
        >
          {hidden ? <EyeOff /> : <Eye />}
        </Tool>
      )}
      <Tool label={tx('pgLeaveLoupe')} onClick={() => s.pair(false)}>
        <X />
      </Tool>
    </>
  )
}

export function FingerReadout({
  s,
  meter,
}: {
  s: Stage
  meter: RefObject<HTMLSpanElement | null>
}) {
  const tx = useText()
  const detail = s.detail
  const gauge = detail?.gauge
  if (!detail || !gauge) return null
  return (
    <div className="pg-gauge">
      <Menu
        label={tx('pgGaugeDigit')}
        value={gauge.finger}
        items={digits}
        onChange={(finger) =>
          s.magnify({ ...detail, gauge: { ...gauge, finger } })
        }
        format={(key) => tx(`pgDigit${key}`)}
      />
      <span
        role="group"
        aria-label={tx('pgGaugeDistance')}
        title={tx('pgGaugeDistance')}
      >
        <span ref={meter} />
      </span>
    </div>
  )
}
