import { useMemo, useRef, useState, type ReactNode } from 'react'
import { FileUp, Replace, ScanLine } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useText } from '@/pages/creative/common'
import { Menu } from '@/pages/creative/stage/fields'
import {
  Parts,
  standard,
  type Transfer,
} from '@/pages/creative/stage/motion-options'
import {
  clipHeld,
  grounded,
  HeldFrames,
  importParts,
  KeptReport,
  localParts,
  speed,
} from '@/pages/creative/stage/motion-takeover'
import type { MotionRegion } from '@/api/creative-stage'
import type { MotionWindow } from '@/api/creative-performance'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Rehearse } from '@/pages/creative/stage/move-library'
import type { BvhSource, measureMotion } from '@/pages/creative/stage/bvh'
import { MotionSource } from '@/pages/creative/stage/motion-source'

const roles = [
  'pgJHips',
  'pgJNeck',
  'pgJHead',
  'pgJLeftArm',
  'pgJLeftForeArm',
  'pgJLeftHand',
  'pgJLeftUpLeg',
  'pgJLeftLeg',
  'pgJLeftFoot',
  'pgToeL',
  'pgJRightArm',
  'pgJRightForeArm',
  'pgJRightHand',
  'pgJRightUpLeg',
  'pgJRightLeg',
  'pgJRightFoot',
  'pgToeR',
] as const

export function MotionImport({
  s,
  play,
  stop,
  blocked,
  decision,
  report,
}: {
  s: Stage
  play: Rehearse
  stop: () => void
  blocked: boolean
  decision: ReactNode
  report: ReactNode
}) {
  const tx = useText()
  const input = useRef<HTMLInputElement>(null)
  const [source, read] = useState<{
    file: BvhSource
    name: string
    measure: typeof measureMotion
  }>()
  const [[start, end], trim] = useState([0, 1])
  const [list, map] = useState<number[]>([])
  const [opts, set] = useState<Transfer<MotionRegion>>(() => {
    // A timed handoff usually wants its approach to end at the prop.
    // Preserve the start of an unmarked walk instead of snapping to stage zero.
    const arrival = s.current.contacts?.grasp?.end
    return { ...standard, alignment: arrival ? 'end' : 'start' }
  })
  const [held, hold] = useState<MotionWindow[]>([])
  const [pin, anchor] = useState(true)
  const [axis, up] = useState<'Y' | 'Z'>('Y')
  const [bad, fail] = useState(false)
  const [loading, parsing] = useState(false)
  const taken = new Set(list.filter((i) => i >= 0))
  const complete = taken.size === roles.length
  const fit = s.audition?.fit
  // A range on the timeline is the time to take over. Steps need the whole shot.
  const chosen = s.selected
  const span = chosen ?? { start: 0, end: s.frames }
  const region = chosen && grounded(opts.region) ? 'upper' : opts.region
  const feet = grounded(region)
  const keep = feet ? [] : clipHeld(held, span)
  const pace = source
    ? speed((end - start) * source.file.step, span.end - span.start)
    : 1
  const joints = useMemo(() => {
    if (!source || !complete) return null
    try {
      return source.measure(source.file, list, axis, start, end)
    } catch {
      return null
    }
  }, [source, complete, list, axis, start, end])
  function range(a: number, b: number) {
    stop()
    s.pause()
    s.seek(a !== start ? span.start : span.end - 1)
    trim([a, b])
  }
  async function select(asset: File) {
    parsing(true)
    fail(false)
    stop()
    read(undefined)
    try {
      const { maxBvhBytes, openMotion, measureMotion } =
        await import('@/pages/creative/stage/bvh')
      if (
        !asset.size ||
        asset.size > maxBvhBytes ||
        !asset.name.toLowerCase().endsWith('.bvh')
      ) {
        fail(true)
        return
      }
      const file = openMotion(await asset.text())
      read({ file, name: asset.name.slice(0, 120), measure: measureMotion })
      trim([0, file.frames - 1])
      map(file.mapping)
    } catch {
      fail(true)
    } finally {
      parsing(false)
    }
  }
  function preview() {
    if (!source || !joints || blocked) return
    play(source.name, {
      source: s.current,
      joints,
      ...opts,
      region,
      alignment: feet ? opts.alignment : 'source',
      plant: pin && feet,
      ...(chosen && { window: chosen }),
      ...(keep.length > 0 && { keep }),
    })
  }
  return (
    <>
      <div hidden>
        <Input
          aria-label={tx('pgMapTitle')}
          type="file"
          accept=".bvh"
          ref={input}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void select(file)
          }}
        />
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={loading || blocked}
        onClick={() => input.current?.click()}
      >
        {source ? <Replace /> : <FileUp />}
        {tx(source ? 'pgMapOther' : 'pgMapFile')}
      </Button>
      {bad && (
        <p role="alert" className="pg-flag">
          {tx('pgMapError')}
        </p>
      )}
      {source && (
        <>
          <div className="pg-file-meta">
            <strong className="pg-ellip" title={source.name}>
              {source.name}
            </strong>
            <code>
              {tx('pgBVHStats', {
                bones: source.file.names.length,
                n: source.file.frames,
                fps: +(1 / source.file.step).toFixed(2),
              })}
            </code>
          </div>
          {decision}
          {joints && (
            <MotionSource
              s={s}
              joints={joints}
              span={span}
              start={start}
              end={end}
              last={source.file.frames - 1}
              range={range}
            />
          )}
          {report}
          {complete && !joints && (
            <>
              <p role="alert" className="pg-flag">
                {tx('pgSrcInvalid')}
              </p>
              {(start !== 0 || end !== source.file.frames - 1) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => range(0, source.file.frames - 1)}
                >
                  {tx('pgSrcClear')}
                </Button>
              )}
            </>
          )}
          {fit && (
            <div className="pg-mapping-report">
              <strong>
                {tx('pgImportedFrames', {
                  from: end - start + 1,
                  to: span.end - span.start,
                })}
              </strong>
              <span>{tx('pgFitScale', { scale: fit.scale })}</span>
              <span>
                {tx(
                  fit.kept
                    ? 'pgFeetKept'
                    : fit.ground === 'detected'
                      ? 'pgFitYes'
                      : fit.ground === 'unresolved'
                        ? 'pgFitNo'
                        : 'pgFitOff',
                )}
              </span>
              <KeptReport s={s} fit={fit} />
              {!!fit.limited.length && (
                <details>
                  <summary>
                    {tx('pgMappingLimits', { n: fit.limited.length })}
                  </summary>
                  <code>{fit.limited.join(' · ')}</code>
                </details>
              )}
            </div>
          )}
          <p className="pg-help">
            {tx(chosen ? 'pgTakeoverRange' : 'pgTakeoverWhole', {
              from: span.start,
              to: span.end - 1,
              rate: pace.toFixed(2),
            })}
          </p>
          <Parts<MotionRegion>
            items={chosen ? localParts : importParts}
            value={{ ...opts, region }}
            onChange={(v) => {
              stop()
              set(v)
            }}
          />
          {feet ? (
            <p className="pg-help">{tx('pgAlignHelp')}</p>
          ) : (
            <HeldFrames
              s={s}
              span={span}
              held={held}
              onChange={(rows) => {
                stop()
                hold(rows)
              }}
            />
          )}
          <div className="pg-setting">
            <span>{tx('pgVertical')}</span>
            <Menu
              label={tx('pgVertical')}
              value={axis}
              items={['Y', 'Z'] as const}
              format={(v) => v}
              onChange={(v) => {
                stop()
                up(v)
              }}
            />
            <span>{tx('pgPinAuto')}</span>
            <Switch
              aria-label={tx('pgPinAuto')}
              size="sm"
              checked={pin && feet}
              disabled={!feet}
              onCheckedChange={(v) => {
                stop()
                anchor(v)
              }}
            />
          </div>
          <details
            className="pg-assignment"
            key={source.name + source.file.frames}
            open={!complete || undefined}
          >
            <summary>{tx('pgRoleMap', { n: taken.size })}</summary>
            {!complete && <p className="pg-help">{tx('pgRoleMissing')}</p>}
            <div className="pg-setting">
              {roles.map((k, i) => (
                <div key={k} className="pg-pair-field">
                  <span>{tx(k)}</span>
                  <Menu
                    label={tx(k)}
                    value={String(list[i])}
                    items={[
                      '-1',
                      ...source.file.names.map((_, j) => String(j)),
                    ]}
                    format={(v) =>
                      +v < 0 ? tx('pgUnassigned') : source.file.names[+v]
                    }
                    onChange={(v) => {
                      stop()
                      map(list.map((item, j) => (j === i ? +v : item)))
                    }}
                  />
                </div>
              ))}
            </div>
          </details>
          {s.frames < 2 || s.frames > 144 ? (
            <p className="pg-flag">{tx('pgFitLong')}</p>
          ) : (
            !fit && (
              <Button size="sm" disabled={blocked || !joints} onClick={preview}>
                <ScanLine />
                {tx('pgFitApply')}
              </Button>
            )
          )}
        </>
      )}
      <p className="pg-help">{tx('pgMapIntro')}</p>
    </>
  )
}
