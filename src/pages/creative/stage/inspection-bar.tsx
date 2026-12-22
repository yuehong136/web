import { EyeOff, Eye, ScanSearch, X, ZoomIn, ZoomOut } from 'lucide-react'
import { joints } from '@/api/creative-performance'
import { Tool, useText } from '@/pages/creative/common'
import { jointName } from '@/pages/creative/stage/axes'
import { Menu } from '@/pages/creative/stage/fields'
import type { Stage } from '@/pages/creative/stage/use-stage'

const steps = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]
export function InspectionBar({ s }: { s: Stage }) {
  const tx = useText()
  const detail = s.detail
  if (!detail) return null
  const index = steps.indexOf(detail.zoom)
  return (
    <>
      <ScanSearch />
      <span className="pg-linked">{tx('pgSynchronized')}</span>
      <Menu
        label={tx('pgJointView')}
        value={detail.joint}
        items={joints}
        onChange={(joint) => s.magnify({ ...detail, joint })}
        format={(key) => tx(jointName(key))}
      />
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
          label={tx(detail.hideProp ? 'pgRevealProp' : 'pgIsolate')}
          active={!!detail.hideProp}
          onClick={() => s.magnify({ ...detail, hideProp: !detail.hideProp })}
        >
          {detail.hideProp ? <EyeOff /> : <Eye />}
        </Tool>
      )}
      <Tool label={tx('pgLeaveLoupe')} onClick={() => s.pair(false)}>
        <X />
      </Tool>
    </>
  )
}
