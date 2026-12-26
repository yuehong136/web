import { useMemo } from 'react'
import { GitCompareArrows, Loader, LocateFixed } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import { useText } from '@/pages/creative/common'
import { laneName } from '@/pages/creative/stage/axes'
import { pickupReport } from '@/pages/creative/stage/junctions'
import type { Figure } from '@/pages/creative/stage/prior-figure'
import type { Stage } from '@/pages/creative/stage/use-stage'
import './version-picker.css'

export function VersionPicker({ s }: { s: Stage }) {
  const tx = useText()
  if (!s.versions.length || s.rest || s.duo) return null
  const value = s.version?.id ?? 'base'
  const title = tx('pgPrior')
  return (
    <div className="pg-reference">
      <Select
        value={value}
        onValueChange={(id) => s.compareVersion(id === 'base' ? '' : id)}
      >
        <SelectTrigger
          aria-label={title}
          title={title}
          data-linked={!!s.version}
        >
          <GitCompareArrows />
          <span>
            {s.version ? tx('vLabel', { n: s.version.number }) : title}
          </span>
        </SelectTrigger>
        <SelectContent className="pg-history-menu">
          <SelectItem value="base">
            {tx(s.active ? 'pgBefore' : 'pgDefaultView')}
          </SelectItem>
          {s.versions.map((r) => (
            <SelectItem key={r.id} value={r.id}>
              <span>{tx('vLabel', { n: r.number })}</span>
              {r.label && (
                <span className="pg-version-label"> · {r.label}</span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function VersionStatus({ s, figure }: { s: Stage; figure: Figure }) {
  const tx = useText()
  const { state } = figure
  if (!s.version || (s.reference && state === 'ready')) return null
  const failed = s.readError || state === 'failed'
  return (
    <div className="pg-screen-message pg-reading" role="status">
      {s.reading || state === 'loading' ? (
        <>
          <Loader className="animate-spin" />
          {tx('pgReading')}
        </>
      ) : failed ? (
        <>
          <span>
            {tx(s.readError ? 'pgNoCheck' : 'performance_asset_changed')}
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              s.readError ? void s.retryReference() : figure.retry()
            }
          >
            {tx('retry')}
          </Button>
        </>
      ) : (
        <span>{tx('pgIncompatibleTake')}</span>
      )}
      <Button size="sm" variant="ghost" onClick={() => s.compareVersion('')}>
        {tx('cancel')}
      </Button>
    </div>
  )
}

export function JumpToChange({ s }: { s: Stage }) {
  const tx = useText()
  const { lane, version, take, reference } = s
  const peak = useMemo(() => {
    if (!version || !reference) return
    const report = pickupReport(
      reference,
      take,
      { start: 0, end: take.frames },
      [lane],
    )
    return report.count ? report.peak : undefined
  }, [version, reference, take, lane])
  if (peak === undefined) return null
  const label = tx('pgPeakTrack', { lane: tx(laneName(lane)), frame: peak })
  return (
    <Button
      size="sm"
      variant="ghost"
      className="pg-reference-peak"
      title={label}
      aria-label={label}
      onClick={() => {
        s.pause()
        s.seek(peak)
      }}
    >
      <LocateFixed />
      {tx('pgJumpDelta')} {peak}
    </Button>
  )
}
