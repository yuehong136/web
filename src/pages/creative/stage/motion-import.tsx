import { useRef, useState } from 'react'
import { FileUp, Replace, ScanLine } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useText } from '@/pages/creative/common'
import { Menu } from '@/pages/creative/stage/fields'
import { Parts, standard } from '@/pages/creative/stage/motion-options'
import type { Stage } from '@/pages/creative/stage/use-stage'
import type { Rehearse } from '@/pages/creative/stage/move-library'
import type { BvhSource } from '@/pages/creative/stage/bvh'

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
}: {
  s: Stage
  play: Rehearse
  stop: () => void
  blocked: boolean
}) {
  const tx = useText()
  const input = useRef<HTMLInputElement>(null)
  const [source, read] = useState<{ file: BvhSource; name: string }>()
  const [list, map] = useState<number[]>([])
  const [opts, set] = useState(standard)
  const [pin, anchor] = useState(true)
  const [axis, up] = useState<'Y' | 'Z'>('Y')
  const [bad, fail] = useState(false)
  const [loading, parsing] = useState(false)
  const taken = new Set(list.filter((i) => i >= 0))
  const complete = taken.size === roles.length
  const fit = s.audition?.fit
  async function select(asset: File) {
    parsing(true)
    fail(false)
    stop()
    read(undefined)
    try {
      const { maxBvhBytes, openMotion } =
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
      read({ file, name: asset.name.slice(0, 120) })
      map(file.mapping)
    } catch {
      fail(true)
    } finally {
      parsing(false)
    }
  }
  async function preview() {
    if (!source || !complete || blocked) return
    fail(false)
    const target = input.current
    try {
      const { measureMotion } = await import('@/pages/creative/stage/bvh')
      if (!target?.isConnected) return
      const joints = measureMotion(source.file, list, axis)
      play(source.name, {
        source: s.current,
        joints,
        ...opts,
        plant: pin && opts.region !== 'upper',
      })
    } catch {
      fail(true)
    }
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
          {fit && (
            <div className="pg-mapping-report">
              <strong>
                {tx('pgImportedFrames', {
                  from: source.file.frames,
                  to: s.frames,
                })}
              </strong>
              <span>{tx('pgFitScale', { scale: fit.scale })}</span>
              <span>
                {tx(
                  fit.ground === 'detected'
                    ? 'pgFitYes'
                    : fit.ground === 'unresolved'
                      ? 'pgFitNo'
                      : 'pgFitOff',
                )}
              </span>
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
          <Parts
            value={opts}
            onChange={(v) => {
              stop()
              set(v)
            }}
          />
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
              checked={pin && opts.region !== 'upper'}
              disabled={opts.region === 'upper'}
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
          {s.frames > 144 ? (
            <p className="pg-flag">{tx('pgFitLong')}</p>
          ) : (
            !fit && (
              <Button
                size="sm"
                disabled={blocked || !complete}
                onClick={() => void preview()}
              >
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
