import { Box3, OrthographicCamera, Vector3 } from 'three'
import {
  digits,
  type Digit,
  type Hand,
  inspectionRegions,
} from '@/pages/creative/stage/inspection'

type Region = readonly [number, number, number, number]
type View = 'before' | 'after'

// A glTF skin gives us joint origins. Never extrapolate a fingertip or
// report displacement of a surface vertex from a bone's local length.
export function handPoints(
  skin: { point: (key: string) => Vector3 },
  side: Hand,
) {
  return {
    wrist: skin.point(side),
    elbow: skin.point(side === 'LeftHand' ? 'LeftForeArm' : 'RightForeArm'),
    fingers: digits.map((name) =>
      [1, 2, 3].map((n) => skin.point(side + name + n)),
    ),
  }
}
type HandPoints = ReturnType<typeof handPoints>

export function alignedHands(
  before: HandPoints,
  after: HandPoints,
  side: Hand,
  finger: Digit,
  width: number,
  height: number,
  zoom: number,
  viewDirection?: Vector3,
) {
  const focus = digits.indexOf(finger)
  const mm = 1000 * before.fingers[focus][2].distanceTo(after.fingers[focus][2])
  const regions = inspectionRegions(Math.max(2, width), Math.max(2, height))
  // Frame both poses together. Individual tracking would conceal wrist travel.
  // The elbow is the lead-in for the wrist line and may lie outside the crop.
  const axis =
    viewDirection?.clone() ??
    new Vector3(side === 'LeftHand' ? 1 : -1, 0.23, -0.07)
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 8)
  camera.position.copy(axis.normalize())
  camera.lookAt(0, 0, 0)
  const inverse = camera.quaternion.clone().invert()
  const box = new Box3()
  for (const pose of [before, after]) {
    for (const point of [pose.wrist, ...pose.fingers.flat()])
      box.expandByPoint(point.clone().applyQuaternion(inverse))
  }
  const center = box.getCenter(new Vector3()).applyQuaternion(camera.quaternion)
  camera.position.copy(center).addScaledVector(axis, 2)
  const size = box.getSize(new Vector3())
  const w = Math.min(regions.before[2], regions.after[2])
  const h = Math.min(regions.before[3], regions.after[3])
  const pitch =
    Math.max(0.31 / Math.min(w, h), (1.48 * size.x) / w, (1.65 * size.y) / h) /
    zoom
  camera.updateMatrixWorld()
  function lens(view: View) {
    const [, , rw, rh] = regions[view]
    camera.right = (pitch * rw) / 2
    camera.left = -camera.right
    camera.top = (pitch * rh) / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    return camera
  }
  function project(view: View, point: Vector3) {
    const [x, y, rw, rh] = regions[view]
    const v = point.clone().project(camera)
    return { x: x + ((v.x + 1) * rw) / 2, y: height - y - ((v.y + 1) * rh) / 2 }
  }
  function overlay(view: View) {
    lens(view)
    const sample = view === 'before' ? before : after
    const wrist = project(view, sample.wrist)
    const paths = [
      [project(view, sample.elbow), wrist],
      ...sample.fingers.map((chain) => [
        wrist,
        ...chain.map((point) => project(view, point)),
      ]),
    ]
    const [x, y, rw, rh] = regions[view]
    return {
      bounds: [x, height - y - rh, rw, rh] as const,
      paths,
      focus: focus + 1,
    }
  }
  return { lens, overlay, mm }
}
export type HandGauge = ReturnType<typeof alignedHands>

export function drawHandGauge(
  ctx: CanvasRenderingContext2D,
  hand: HandGauge,
  colors: CSSStyleDeclaration,
) {
  const color = (name: string) =>
    colors.getPropertyValue('--pg-bone-' + name).trim()
  const neutral = color('joint'),
    highlight = color('selected'),
    edge = color('edge')
  for (const view of ['before', 'after'] as const) {
    const { bounds, paths, focus } = hand.overlay(view)
    ctx.save()
    try {
      clip(ctx, bounds)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      const scale = Math.min(
        1,
        Math.max(0.61, Math.min(bounds[2], bounds[3]) / 340),
      )
      // Draw the selected digit last so an occluded joint remains readable.
      const order = [0, 1, 2, 3, 4, 5].filter((i) => i !== focus).concat(focus)
      for (const i of order) {
        const path = paths[i],
          active = i === focus
        ctx.beginPath()
        ctx.moveTo(path[0].x, path[0].y)
        for (const p of path.slice(1)) ctx.lineTo(p.x, p.y)
        ctx.lineWidth = (active ? 4 : 3) * scale
        ctx.strokeStyle = edge
        ctx.stroke()
        ctx.lineWidth = (active ? 2.3 : 1.5) * scale
        ctx.strokeStyle = active ? highlight : neutral
        ctx.stroke()
      }
      for (const i of order) {
        const path = paths[i]
        for (let j = 1; j < path.length; j++) {
          const p = path[j],
            active = i === focus
          ctx.beginPath()
          ctx.arc(
            p.x,
            p.y,
            (active && j === 3 ? 4.4 : 2.8) * scale,
            0,
            2 * Math.PI,
          )
          ctx.lineWidth = 1.3
          ctx.fillStyle = active ? highlight : neutral
          ctx.strokeStyle = edge
          ctx.fill()
          ctx.stroke()
        }
      }
    } finally {
      ctx.restore()
    }
  }
}

function clip(g: CanvasRenderingContext2D, bounds: Region) {
  g.beginPath()
  g.rect(...bounds)
  g.clip()
}
