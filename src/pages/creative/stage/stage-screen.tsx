import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'
import {
  Aperture,
  ArrowDownToLine,
  Bone,
  Camera,
  Columns2,
  Expand,
  Fingerprint,
  Grid3X3,
  Hand,
  Maximize2,
  Minimize2,
  Orbit,
  RefreshCcw,
  ScanEye,
  ScanSearch,
  SplitSquareHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSession, useDesk } from '@/pages/creative/session'
import { Problem, Tool, useText } from '@/pages/creative/common'
import { download } from '@/pages/creative/download'
import { timecode } from '@/pages/creative/timeline'
import { Viewport, type Display } from '@/pages/creative/stage/viewport'
import { FrameLayers } from '@/pages/creative/stage/frame-layers'
import {
  FingerReadout,
  InspectionBar,
} from '@/pages/creative/stage/inspection-bar'
import { SeamCheck } from '@/pages/creative/stage/seam-check'
import {
  VersionPicker,
  VersionStatus,
  JumpToChange,
} from '@/pages/creative/stage/version-picker'
import { ContactWarning } from '@/pages/creative/stage/contact-editor'
import { FramingPanel } from '@/pages/creative/stage/framing-panel'
import { readActor, weightScale } from '@/pages/creative/stage/skin'
import { picturesOf, usePictures } from '@/pages/creative/stage/cloth'
import { usePriorFigure } from '@/pages/creative/stage/prior-figure'
import { display as channelValue, laneName } from '@/pages/creative/stage/axes'
import { at, clipTake } from '@/pages/creative/stage/curves'
import { pickContact, dragContact } from '@/pages/creative/stage/contact-view'
import { takeName } from '@/pages/creative/stage/takes-bar'
import type { Stage } from '@/pages/creative/stage/use-stage'

export function StageScreen({
  s,
  cards,
}: {
  s: Stage
  cards: RefObject<HTMLDivElement | null>
}) {
  const space = useSession()
  const { pid } = space
  const tx = useText()
  const format = useDesk((v) => v.doc.format)
  const aspect = format === 'wide' ? 16 / 9 : format === 'tall' ? 9 / 16 : 1
  const canvas = useRef<HTMLCanvasElement>(null)
  const ink = useRef<HTMLCanvasElement>(null)
  const meter = useRef<HTMLSpanElement>(null)
  const viewport = useRef<Viewport | null>(null)
  const [attempt, retry] = useState(0)
  const [loaded, mounted] = useState('')
  const [failure, fail] = useState('')
  const { compare, detail, full, reportFabrics } = s
  const video = s.timeline.video
  const worn = useMemo(
    () => picturesOf(video.map((v) => clipTake(v.clip, v.asset))),
    [video],
  )
  const { pictures } = usePictures(
    space,
    Array.from(new Set([...worn, ...picturesOf([s.take, s.reference])])),
  )
  const showContacts =
    s.page === 'pgMoves' &&
    s.anchors.section === 'pgTouches' &&
    !s.rest &&
    !compare &&
    s.guides === 'none' &&
    !s.review
  const display: Display = {
    contactMode: showContacts
      ? {
          point: s.anchors.point,
          pick: (p) => pickContact(s, p),
          move: (p, v, id) => dragContact(s, p, v.x, v.y, v.z, id),
        }
      : undefined,
    take: s.take,
    frame: s.frame,
    before: s.reference,
    pairAspect: full ? aspect : undefined,
    detail,
    onMeasure: (mm) => {
      if (meter.current) {
        const label = tx('pgGaugeReading', { value: mm.toFixed(2) })
        if (meter.current.textContent !== label)
          meter.current.textContent = label
      }
    },
    split: s.split,
    pictures,
    eye: s.eye,
    overlay: s.guides,
    rest: s.rest,
    joint: s.joint,
    writable:
      s.armed && !s.playing && !compare && (!showContacts || !s.selected),
    select: s.select,
    reach: (patch, id) => s.pose(patch, 'reach-' + id),
  }
  const latest = useRef(display)
  useLayoutEffect(() => {
    latest.current = display
    viewport.current?.apply(display)
  })
  const rig = s.take.rig,
    source = s.source
  const key = [pid, rig, source?.asset, attempt].join('.')
  const ready = loaded === key
  const waiting = s.catalog.isLoading
  useEffect(() => {
    const node = canvas.current
    const mask = ink.current
    if (!node || !mask || waiting) return
    const abort = new AbortController()
    const lost = () => {
      if (!abort.signal.aborted) fail('pgWebGL')
    }
    void readActor(pid, rig, source, abort.signal).then(
      (skin) => {
        if (abort.signal.aborted) {
          skin.destroy()
          return
        }
        try {
          viewport.current = new Viewport(
            node,
            mask,
            skin,
            latest.current,
            lost,
          )
          reportFabrics({ rig, parts: skin.fabrics })
          mounted(key)
          fail('')
        } catch {
          skin.destroy()
          lost()
        }
      },
      () => {
        if (!abort.signal.aborted) fail('performance_asset_changed')
      },
    )
    return () => {
      abort.abort()
      viewport.current?.destroy()
      viewport.current = null
    }
  }, [pid, key, rig, source, waiting, reportFabrics])
  const figure = usePriorFigure(pid, s, viewport, ready ? key : '')
  const painted = useRef(new WeakMap<HTMLCanvasElement, string>())
  useEffect(() => {
    const list = cards.current
    const v = viewport.current
    if (
      !list ||
      !v ||
      !ready ||
      waiting ||
      s.playing ||
      failure ||
      !window.IntersectionObserver
    )
      return
    const queue = new Set<HTMLCanvasElement>()
    const sources = new Map(
      video.map((piece) => [piece.clip.id, clipTake(piece.clip, piece.asset)]),
    )
    let work = 0
    const paint = () => {
      work = 0
      for (const canvas of queue) {
        queue.delete(canvas)
        const take = sources.get(canvas.dataset.clip ?? '')
        if (!take || take.rig !== rig || !canvas.offsetWidth) continue
        const loaded = picturesOf([take]).filter((id) => pictures.has(id))
        const tag = JSON.stringify([take, aspect, key, loaded])
        if (painted.current.get(canvas) === tag) continue
        if (v.thumbnail(take, canvas, aspect)) painted.current.set(canvas, tag)
        break
      }
      if (queue.size) work = requestAnimationFrame(paint)
    }
    const observer = new IntersectionObserver((entries) => {
      for (const item of entries) {
        if (!(item.target instanceof HTMLCanvasElement)) continue
        if (item.isIntersecting) queue.add(item.target)
        else queue.delete(item.target)
      }
      if (!work && queue.size) work = requestAnimationFrame(paint)
    })
    const delay = window.setTimeout(
      () =>
        list
          .querySelectorAll('canvas[data-clip]')
          .forEach((el) => observer.observe(el)),
      165,
    )
    return () => {
      window.clearTimeout(delay)
      observer.disconnect()
      cancelAnimationFrame(work)
    }
  }, [
    video,
    cards,
    key,
    aspect,
    rig,
    ready,
    waiting,
    s.playing,
    failure,
    pictures,
  ])
  const orbit = s.eye === 'orbit'
  const [snap, snapError] = useState(false)
  return (
    <section className="pg-screen" aria-label={tx('pgPreview')}>
      <div className="pg-tools">
        <div className="pg-switch">
          <button
            type="button"
            aria-pressed={!orbit}
            onClick={() => s.view('shot')}
          >
            <Camera />
            {tx('pgShot')}
          </button>
          <button
            type="button"
            aria-pressed={orbit}
            onClick={() => {
              s.pause()
              s.view('orbit')
            }}
          >
            <Orbit />
            {tx('pgOrbit')}
          </button>
        </div>
        <VersionPicker s={s} />
        {(detail || full) && s.version && <JumpToChange s={s} />}
        <FrameLayers
          s={s}
          capture={(size) => viewport.current?.layers(size)}
          disabled={
            !ready || !!failure || waiting || compare || s.playing || s.rest
          }
        />
        {orbit && (
          <>
            <Tool
              label={tx('pgFit')}
              onClick={() => viewport.current?.resetView()}
            >
              <RefreshCcw />
            </Tool>
            <Button
              size="sm"
              variant="outline"
              disabled={
                !ready ||
                !s.armed ||
                !!detail ||
                s.playing ||
                s.rest ||
                ['orbit', 'elevation', 'distance', 'bank'].some((c) =>
                  s.take.pins.some((k) => c === k),
                )
              }
              onClick={() => {
                const pose = viewport.current?.cameraKeys()
                if (pose && s.pose(pose)) s.view('shot')
              }}
            >
              {tx('pgKeyCamera')}
            </Button>
          </>
        )}
        <span className="pg-push" />
        {s.canCompare && (
          <>
            <Tool
              active={!!detail}
              label={tx('pgLoupe')}
              onClick={() => s.pair(detail ? false : 'detail')}
            >
              <ScanSearch />
            </Tool>
            <Tool
              active={full}
              label={tx('pgCompareFrames')}
              onClick={() => s.pair(full ? false : 'full')}
            >
              <Columns2 />
            </Tool>
            <Tool
              active={compare && !detail && !full}
              label={tx('pgCompareWipe')}
              onClick={() =>
                s.pair(compare && !detail && !full ? false : 'wipe')
              }
            >
              <SplitSquareHorizontal />
            </Tool>
          </>
        )}
        <Tool
          active={s.grid && !detail}
          disabled={!!detail}
          label={tx('pgGuide')}
          onClick={() => s.lines(!s.grid)}
        >
          <Grid3X3 />
        </Tool>
        <Tool
          active={s.guides === 'hands'}
          label={tx('pgHandles')}
          disabled={compare}
          onClick={() => s.guide(s.guides === 'hands' ? 'none' : 'hands')}
        >
          <Hand />
        </Tool>
        <Tool
          active={detail?.gauge?.bones ?? s.guides === 'skeleton'}
          label={tx('pgBones')}
          disabled={compare && !detail?.gauge}
          onClick={() =>
            detail?.gauge
              ? s.magnify({
                  ...detail,
                  gauge: { ...detail.gauge, bones: !detail.gauge.bones },
                })
              : s.guide(s.guides === 'skeleton' ? 'none' : 'skeleton')
          }
        >
          <Bone />
        </Tool>
        <Tool
          active={s.guides === 'weight'}
          label={tx('pgWeight')}
          disabled={compare}
          onClick={() => s.guide(s.guides === 'weight' ? 'none' : 'weight')}
        >
          <Fingerprint />
        </Tool>
        <Tool
          label={tx('pgGrab')}
          disabled={!ready || !!failure || compare || s.playing}
          onClick={async () => {
            try {
              const picture = await viewport.current?.capture()
              if (picture)
                download(
                  picture,
                  'Studio-' + (s.subject.index + 1) + '-' + s.frame + '.png',
                )
            } catch {
              snapError(true)
            }
          }}
        >
          <ArrowDownToLine />
        </Tool>
        <Tool
          label={tx(s.immersive ? 'pgExitFocus' : 'pgFocus')}
          shortcut="F"
          active={s.immersive}
          onClick={() => s.expand(!s.immersive)}
        >
          {s.immersive ? <Minimize2 /> : <Maximize2 />}
        </Tool>
      </div>
      <div className="pg-matte">
        <div
          className="pg-frame"
          data-pair={full ? format : undefined}
          style={{
            width:
              orbit || detail
                ? '100%'
                : 'min(100cqw, ' + 100 * aspect + 'cqh * var(--pg-span, 1))',
            height:
              orbit || detail
                ? '100%'
                : 'min(100cqh, ' + 100 / aspect + 'cqw / var(--pg-span, 1))',
          }}
        >
          <canvas
            className="pg-scene"
            tabIndex={0}
            aria-label={tx('pgPreview')}
            ref={canvas}
          />
          <div aria-hidden="true">
            <canvas className="pg-marks" ref={ink} />
          </div>
          {s.grid && !detail && <div className="pg-gridlines" />}
          {s.grid && full && <div className="pg-gridlines pg-candidate-grid" />}
          {compare && (
            <>
              {detail || full ? (
                <div className="pg-split-line pg-divide" />
              ) : (
                <>
                  <div
                    className="pg-split-line"
                    style={{ left: s.split + '%' }}
                  >
                    <SplitSquareHorizontal />
                  </div>
                  {/* eslint-disable-next-line no-restricted-syntax -- This transparent full-frame A/B wipe is a range, not a text field. */}
                  <input
                    type="range"
                    className="pg-compare"
                    aria-label={tx('pgWipe')}
                    min={0}
                    max={100}
                    value={s.split}
                    onChange={(e) => s.wipe(e.currentTarget.valueAsNumber)}
                  />
                </>
              )}
              <span className="pg-before">
                {s.duo
                  ? takeName(s.duo, 'A')
                  : s.version
                    ? tx('vLabel', { n: s.version.number })
                    : tx(s.review ? 'pgBefore' : 'pgReference')}
                {(detail || full) && s.reference && (
                  <span className="pg-readval">
                    {tx(laneName(s.lane))}{' '}
                    <b>
                      {channelValue(s.lane, at(s.reference, s.lane, s.frame))}
                    </b>
                  </span>
                )}
              </span>
              <span className="pg-after">
                {s.duo
                  ? takeName(s.duo, 'B')
                  : tx(s.review ? 'pgAfter' : 'pgSelected')}
                {(detail || full) && (
                  <span className="pg-readval">
                    {tx(laneName(s.lane))}{' '}
                    <b>{channelValue(s.lane, at(s.take, s.lane, s.frame))}</b>
                  </span>
                )}
              </span>
            </>
          )}
          {ready && !failure && detail?.gauge && (
            <FingerReadout s={s} meter={meter} />
          )}
          {s.guides === 'weight' && !compare && (
            <div className="pg-heat">
              <span>0</span>
              <b style={{ background: weightScale }} />
              <span>1</span>
            </div>
          )}
        </div>
        <VersionStatus s={s} figure={figure} />
        {ready && !failure && <ContactWarning s={s} />}
        {(failure || !ready || snap) && (
          <div className="pg-screen-message">
            {failure ? (
              <>
                <span>
                  {tx(
                    failure === 'pgWebGL'
                      ? 'pgWebGL'
                      : 'performance_asset_changed',
                  )}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    fail('')
                    retry((n) => n + 1)
                    void s.catalog.refetch()
                  }}
                >
                  {tx('retry')}
                </Button>
              </>
            ) : snap ? (
              <Problem
                reason="media_offline"
                dismiss={() => snapError(false)}
              />
            ) : (
              <output>{tx('loading')}</output>
            )}
          </div>
        )}
      </div>
      <div className="pg-readout">
        {detail ? (
          <>
            <InspectionBar s={s} />
            <span className="pg-push" />
          </>
        ) : (
          <>
            {s.rest ? <Bone /> : orbit ? <ScanEye /> : <Aperture />}
            <span>
              {tx(
                s.rest
                  ? 'pgRest'
                  : orbit
                    ? 'pgOrbit'
                    : s.duo
                      ? 'pgTakes'
                      : s.review
                        ? 'pgAfter'
                        : 'pgPreview',
              )}
            </span>
            <code>{Math.round(at(s.take, 'lens', s.frame))} mm</code>
            {!orbit && (
              <code>{Math.round(at(s.take, 'distance', s.frame))} cm</code>
            )}
            <span className="pg-push" />
            {ready && !s.rest && <SeamCheck s={s} />}
            {ready &&
              !waiting &&
              !failure &&
              (!orbit || !!s.take.contacts) &&
              !s.rest && (
                <FramingPanel key={key} s={s} aspect={aspect} view={viewport} />
              )}
            <Expand />
            <code>
              {format === 'wide' ? '16∶9' : format === 'tall' ? '9∶16' : '1∶1'}
            </code>
          </>
        )}
        <code>{timecode(s.subject.start + s.frame)}</code>
      </div>
    </section>
  )
}
