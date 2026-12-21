import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { CircleCheck, Focus, MessageSquarePlus, Scaling } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { getCurrentLanguage } from '@/locales/i18n'
import {
  frameChanges,
  markDifferences,
  type PixelScan,
  type PixelRect,
} from './board-difference'
import { Tool, useText } from './common'
import styles from './screening-difference.css?inline'

type Plates = { a: string; b: string; width: number; height: number }
type Display = 'a' | 'mask' | 'b'

async function scan(
  canvas: HTMLCanvasElement,
  plates: Plates,
  signal: AbortSignal,
) {
  const { width, height } = plates
  // Studio outputs are currently at most 1080². Never allocate an arbitrary
  // readback for an unrecognized format.
  if (width * height > 2_100_000 || Math.max(width, height) > 2048)
    throw new RangeError()
  const [a, b] = await Promise.all(
    [plates.a, plates.b].map(async (url) => {
      const image = new Image()
      image.src = url
      await image.decode()
      if (image.naturalWidth !== width || image.naturalHeight !== height)
        throw new RangeError()
      return image
    }),
  )
  signal.throwIfAborted()
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', {
    willReadFrequently: true,
    colorSpace: 'srgb',
  })
  if (!ctx) throw new Error()
  const read = (image: HTMLImageElement) => {
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0)
    return ctx.getImageData(0, 0, width, height)
  }
  const first = read(a),
    second = read(b)
  const samples = (im: ImageData) =>
    new Uint32Array(im.data.buffer, im.data.byteOffset, im.data.byteLength / 4)
  const result = markDifferences(samples(first), samples(second), width, height)
  ctx.putImageData(first, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = getComputedStyle(canvas).color
  ctx.fillRect(0, 0, width, height)
  return result
}

function position({ x, y, width, height }: PixelRect, parent: PixelRect) {
  return {
    left: ((x - parent.x) / parent.width) * 100 + '%',
    top: ((y - parent.y) / parent.height) * 100 + '%',
    width: (width / parent.width) * 100 + '%',
    height: (height / parent.height) * 100 + '%',
  }
}

export function ScreeningDifference({
  a,
  b,
  width,
  height,
  children,
  onMark,
}: Plates & { children?: ReactNode; onMark?: (area: PixelRect) => void }) {
  const tx = useText()
  const [result, setResult] = useState<PixelScan | 'error'>()
  const [zoom, focus] = useState(false)
  const [display, show] = useState<Display>('mask')
  const ref = useRef<HTMLCanvasElement>(null)
  // The caller keys this view by both local media URLs. A late decode cannot
  // paint the next pair. Only the two already authorized blobs are decoded.
  useEffect(() => {
    if (!ref.current) return
    const controller = new AbortController()
    void scan(ref.current, { a, b, width, height }, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setResult(value)
      },
      () => {
        if (!controller.signal.aborted) setResult('error')
      },
    )
    return () => controller.abort()
  }, [a, b, width, height])
  const full = { x: 0, y: 0, width, height }
  const stats = result === 'error' ? undefined : result
  const box = stats?.bounds
  const crop = box ? frameChanges(box, width, height) : full
  const view = zoom ? crop : full
  const marker = !!box && display === 'mask'
  const count = stats?.count ?? 0
  const measured = new Intl.NumberFormat(getCurrentLanguage()).format(count)
  const labels = { a: tx('rvPeekA'), mask: tx('rvHighlight'), b: tx('rvPeekB') }
  return (
    <>
      <style>{styles}</style>
      {box && onMark && (
        <div className="rv-mark-change">
          <Button
            variant="outline"
            size="sm"
            aria-label={tx('rvMarkBox')}
            onClick={() => onMark(box)}
          >
            <MessageSquarePlus />
            <span>{tx('rvMarkBox')}</span>
          </Button>
        </div>
      )}
      <div className="rv-projector">
        <div className="rv-pane">
          <div
            className="rv-aperture rv-inspect"
            data-mark={marker}
            style={{ '--ratio': view.width / view.height } as CSSProperties}
          >
            <div style={position(full, view)}>
              <img
                draggable={false}
                alt={display === 'a' ? labels.a : labels.b}
                src={display === 'a' ? a : b}
              />
              <canvas hidden={!marker} ref={ref} aria-label={labels.mask} />
              {marker && <i aria-hidden="true" style={position(box, full)} />}
            </div>
          </div>
        </div>
      </div>
      <div className="rv-still rv-readout">
        <output>
          {result === 'error' ? (
            tx('rvScanFailed')
          ) : !stats ? (
            tx('rvScanning')
          ) : count === 0 ? (
            <>
              <CircleCheck />
              {tx('rvNoPixelChange')}
            </>
          ) : (
            <>
              <span className="rv-count-long">
                {tx('rvPixels', { pixels: measured })}
              </span>
              <span aria-hidden="true" className="rv-count-short">
                {tx('rvPixelsShort', { pixels: measured })}
              </span>
            </>
          )}
        </output>
        {box && (
          <div className="rv-row">
            <SegmentedControl
              size="sm"
              aria-label={tx('rvInspect')}
              value={display}
              onValueChange={show}
              options={[
                {
                  value: 'a',
                  label: (
                    <>
                      <span aria-hidden="true">{tx('rvSideA')}</span>
                      <span className="sr-only">{labels.a}</span>
                    </>
                  ),
                },
                { value: 'mask', label: labels.mask },
                {
                  value: 'b',
                  label: (
                    <>
                      <span aria-hidden="true">{tx('rvSideB')}</span>
                      <span className="sr-only">{labels.b}</span>
                    </>
                  ),
                },
              ]}
            />
            {(crop.width < width || crop.height < height) && (
              <Tool
                label={tx(zoom ? 'rvUnfocus' : 'rvFocus')}
                active={zoom}
                onClick={() => focus(!zoom)}
              >
                {zoom ? <Scaling /> : <Focus />}
              </Tool>
            )}
          </div>
        )}
        <div className="rv-row">{children}</div>
      </div>
    </>
  )
}
