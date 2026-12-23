import { Vector3, type PerspectiveCamera } from 'three'
import { contactTime } from '@/api/creative-contacts'
import type { Joint, PerformanceTake } from '@/api/creative-performance'
import {
  matching,
  localSpan,
  pinFree,
  type Target,
} from '@/pages/creative/stage/contact-view'
import { propOrigin, palmHeight } from '@/pages/creative/stage/supports'

export type ContactMode = {
  point?: Target
  pick: (p: Target) => void
  move: (p: Target, v: Vector3, id: number) => void
}
export type Handle = { target: Target; world: Vector3; editable: boolean }
type Marker = {
  key: Joint
  x: number
  y: number
  anchor: Handle
  live: boolean
  selected: boolean
  yaw?: number
}

export function contactMarkers(
  g: CanvasRenderingContext2D,
  camera: PerspectiveCamera,
  w: number,
  h: number,
  take: PerformanceTake,
  frame: number,
  selected?: Target,
) {
  const c = take.contacts
  const markers: Marker[] = []
  if (!c) return markers
  const at = contactTime(c, frame),
    style = getComputedStyle(g.canvas)
  const tone = (key: string) => style.getPropertyValue('--' + key).trim()
  const color = {
    L: tone('color-success-fg'),
    R: tone('color-accent-fg'),
    grasp: tone('color-warning-fg'),
  }
  const project = (p: Vector3) => {
    const v = p.clone().project(camera)
    return {
      x: ((v.x + 1) * w) / 2,
      y: ((1 - v.y) * h) / 2,
      visible:
        v.z >= -1 && v.z <= 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1,
    }
  }
  function put(
    key: Joint,
    target: Target,
    world: Vector3,
    live: boolean,
    yaw?: number,
  ) {
    const { x, y, visible } = project(world)
    if (visible)
      markers.push({
        key,
        x,
        y,
        live,
        yaw,
        selected: matching(selected, target),
        anchor: { target, world, editable: live && pinFree(take, target.lane) },
      })
  }
  for (const lane of ['L', 'R'] as const) {
    c.floor?.[lane].forEach((step, index) => {
      if (!localSpan(c, take.frames, step.start, step.end)) return
      const p = new Vector3(step.x / 1000, 0.015, step.z / 1000)
      put(
        lane === 'L' ? 'LeftFoot' : 'RightFoot',
        { lane, index },
        p,
        step.start <= at && at < step.end,
        step.yaw,
      )
    })
  }
  const grip = c.grasp
  if (
    grip &&
    grip.end > 0 &&
    at <= grip.end &&
    (!c.clock || grip.lift >= c.clock.ticks[0])
  ) {
    put(
      grip.side === 'L' ? 'LeftHand' : 'RightHand',
      { lane: 'grasp', index: 0 },
      propOrigin(grip),
      grip.start === grip.end ||
        (at >= grip.touch && at <= grip.lift) ||
        (!!c.clock && c.clock.ticks[take.frames - 1] < grip.touch),
    )
  }
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const shade = 'rgba(7,16,25,.92)'
  for (const lane of ['L', 'R'] as const) {
    const path = markers.filter((m) => m.anchor.target.lane === lane)
    g.beginPath()
    path.forEach(({ x, y }, i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.setLineDash([3, 5])
    g.lineWidth = 1.6
    g.globalAlpha = 0.74
    g.strokeStyle = color[lane]
    g.stroke()
  }
  g.setLineDash([])
  // Draw the selected handle last. Projection is in CSS pixels, just like hit testing.
  markers.sort(
    (a, b) =>
      Number(a.selected) - Number(b.selected) ||
      Number(a.live) - Number(b.live),
  )
  for (const { x, y, live, selected: chosen, anchor, yaw } of markers) {
    const { target, world } = anchor
    const hue = color[target.lane]
    const radius = chosen ? 11 : live ? 9 : 7
    g.save()
    g.translate(x, y)
    g.globalAlpha = chosen || live ? 1 : 0.72
    g.strokeStyle = hue
    if (yaw !== undefined) {
      const rad = (yaw * Math.PI) / 180
      const toe = project(
        new Vector3(
          world.x + Math.sin(rad) * 0.13,
          world.y,
          world.z + Math.cos(rad) * 0.13,
        ),
      )
      const a = Math.atan2(toe.y - y, toe.x - x)
      g.save()
      g.rotate(a)
      g.fillStyle = hue
      g.beginPath()
      g.moveTo(radius, -3)
      g.lineTo(radius + 6, 0)
      g.lineTo(radius, 3)
      g.fill()
      g.restore()
    } else {
      const palm = project(world.clone().add(new Vector3(0, -palmHeight, 0)))
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(palm.x - x, palm.y - y)
      g.lineWidth = 1.4
      g.stroke()
    }
    g.beginPath()
    g.arc(0, 0, radius, 0, Math.PI * 2)
    g.fillStyle = shade
    g.fill()
    g.lineWidth = chosen ? 2.5 : 1.5
    g.stroke()
    if (chosen) {
      g.beginPath()
      g.arc(0, 0, radius + 4, 0, Math.PI * 2)
      g.lineWidth = 1
      g.stroke()
    }
    g.fillStyle = 'white'
    if (target.lane === 'grasp') {
      g.rotate(Math.PI / 4)
      g.fillRect(-3, -3, 6, 6)
    } else {
      g.font = '600 ' + (live || chosen ? 11 : 9) + 'px system-ui'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(target.lane, 0, 0.5)
    }
    g.restore()
  }
  g.restore()
  return markers.reverse()
}
