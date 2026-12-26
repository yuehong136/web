import {
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import {
  contactMarkers,
  type Handle,
  type ContactMode,
} from '@/pages/creative/stage/contact-markers'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  inspectCamera,
  type Inspection,
  inspectionRegions,
  isHand,
  propHidden,
} from '@/pages/creative/stage/inspection'
import {
  alignedHands,
  handPoints,
  drawHandGauge,
  type HandGauge,
} from '@/pages/creative/stage/hand-gauge'
import { renderPlates } from '@/pages/creative/stage/plates'
import { framing } from '@/pages/creative/stage/composition'
import type { Joint, PerformanceTake } from '@/api/creative-performance'
import { joints } from '@/api/creative-performance'
import { links } from '@/pages/creative/stage/bone-links'
import { type Pose } from '@/pages/creative/stage/curves'
import { Kinematics } from '@/pages/creative/stage/kinematics'
import { Scenery, frameCamera } from '@/pages/creative/stage/scenery'
import type { ActorSkin } from '@/pages/creative/stage/skin'
import type { Pictures } from '@/pages/creative/stage/cloth'

export type Eye = 'shot' | 'orbit'
export type Overlay = 'none' | 'hands' | 'skeleton' | 'weight'
export type Display = {
  take: PerformanceTake
  frame: number
  before?: PerformanceTake
  detail?: Inspection
  onMeasure?: (mm: number) => void
  // Preserve the camera gate when presenting two independent views.
  pairAspect?: number
  split: number
  pictures: Pictures
  eye: Eye
  overlay: Overlay
  contactMode?: ContactMode
  rest: boolean
  joint: Joint
  writable: boolean
  select: (key: Joint) => void
  reach: (values: Partial<Pose>, id: number) => void
}
type Region = readonly [x: number, y: number, width: number, height: number]
type Hit = { key: Joint; x: number; y: number; anchor?: Handle }
const degree = 180 / Math.PI
let dragSequence = 0
type Drag = {
  target?: Handle['target']
  id: number
  seq: number
  at: number
  eye: Eye
  side: 'L' | 'R'
  plane: Plane
  offset: Vector3
}

export class Viewport {
  private renderer: WebGLRenderer
  private art = new Scenery()
  private camera = new PerspectiveCamera(42, 1, 0.012, 120)
  private loupe = new PerspectiveCamera(30, 1, 0.008, 120)
  private rig: Kinematics
  private other?: Kinematics
  private controls: OrbitControls
  private env: WebGLRenderTarget
  private paint: CanvasRenderingContext2D
  private observer: ResizeObserver
  private request = 0
  private ratio = 1
  private width = 1
  private height = 1
  private hits: Hit[] = []
  private drag?: Drag
  private reset = true
  private ui: Display
  private disposed = false
  private remote = new AbortController()
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly mask: HTMLCanvasElement,
    skin: ActorSkin,
    initial: Display,
    lost: () => void,
  ) {
    this.ui = initial
    const paint = mask.getContext('2d')
    if (!paint) throw new Error('no_preview')
    this.paint = paint
    this.rig = new Kinematics(skin)
    skin.wear(initial.pictures)
    const r = (this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }))
    r.toneMapping = NeutralToneMapping
    r.toneMappingExposure = 0.92
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    const pmrem = new PMREMGenerator(r)
    const room = new RoomEnvironment()
    this.env = pmrem.fromScene(room, 0.04)
    this.art.world.environment = this.env.texture
    this.art.world.environmentIntensity = 0.21
    pmrem.dispose()
    room.dispose()
    this.art.world.add(skin.root)
    const { signal } = this.remote
    canvas.addEventListener('webglcontextlost', lost, { signal })
    canvas.addEventListener('pointerdown', this.down, { capture: true, signal })
    canvas.addEventListener('pointermove', this.move, { signal })
    canvas.addEventListener('pointerup', this.end, { signal })
    canvas.addEventListener('pointercancel', this.end, { signal })
    canvas.addEventListener('lostpointercapture', this.end, { signal })
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enablePan = false
    this.controls.minDistance = 0.45
    this.controls.maxDistance = 9.8
    this.controls.minPolarAngle = Math.PI / 12
    this.controls.maxPolarAngle = (Math.PI * 125) / 180
    this.controls.enabled = initial.eye === 'orbit'
    this.controls.addEventListener('change', this.schedule)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    this.resize()
  }
  private resize = () => {
    if (this.disposed) return
    this.width = Math.max(1, this.canvas.clientWidth)
    this.height = Math.max(1, this.canvas.clientHeight)
    this.ratio = Math.min(
      window.devicePixelRatio || 1,
      2,
      2304 / this.width,
      1800 / this.height,
    )
    this.renderer.setDrawingBufferSize(this.width, this.height, this.ratio)
    this.mask.width = this.canvas.width
    this.mask.height = this.canvas.height
    this.paint.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    this.schedule()
  }
  private schedule = () => {
    if (!this.request && !this.disposed)
      this.request = requestAnimationFrame(() => this.draw())
  }
  apply(ui: Display) {
    if (ui.eye !== this.ui.eye || ui.rest !== this.ui.rest) this.reset = true
    if (
      this.drag &&
      (!ui.writable ||
        ui.eye !== this.drag.eye ||
        ui.frame !== this.drag.at ||
        ui.rest ||
        (this.drag.target
          ? !ui.contactMode
          : ui.overlay === 'none' || !!ui.contactMode))
    )
      this.release()
    this.ui = ui
    this.rig.skin.wear(ui.pictures)
    this.other?.skin.wear(ui.pictures)
    this.controls.enabled = ui.eye === 'orbit' && !this.drag
    this.schedule()
  }
  /** A second figure, for an earlier take that another one played. */
  beside(skin?: ActorSkin) {
    this.other?.skin.destroy()
    this.other = skin && new Kinematics(skin)
    if (skin) {
      skin.wear(this.ui.pictures)
      skin.root.visible = false
      this.art.world.add(skin.root)
    }
    this.schedule()
  }
  private player(before: PerformanceTake) {
    return [this.rig, this.other].find((r) => r?.skin.root.name === before.rig)
  }
  resetView() {
    this.reset = true
    this.schedule()
  }
  cameraKeys() {
    return {
      distance: Math.round(this.controls.getDistance() * 100),
      orbit: Math.round(this.controls.getAzimuthalAngle() * degree),
      elevation: Math.round(90 - this.controls.getPolarAngle() * degree),
      bank: 0,
    }
  }
  private render(
    take: PerformanceTake,
    active: boolean,
    pair?: HandGauge,
    rig = this.rig,
  ) {
    const { camera, art, ui } = this
    this.rig.skin.root.visible = rig === this.rig
    if (this.other) this.other.skin.root.visible = rig === this.other
    const { detail } = ui
    const heat = ui.overlay === 'weight' ? ui.joint : null
    // Both windows usually share one actor. Sample the edited hand once
    // before posing the reference, then render both through a single lens.
    const hand =
      detail?.gauge && isHand(detail.joint) ? detail.joint : undefined
    let edited
    if (!active && hand) {
      this.rig.pose(ui.take, ui.frame, heat, ui.rest)
      edited = handPoints(this.rig.skin, hand)
    }
    const p = rig.pose(take, ui.frame, heat, ui.rest)
    const aspect = ui.pairAspect ?? this.width / this.height
    if (ui.eye === 'shot' || this.reset) {
      const point = frameCamera(camera, p, aspect)
      if (ui.eye === 'orbit') {
        this.controls.target.copy(point)
        this.controls.update()
      }
    } else {
      camera.aspect = aspect
      camera.fov = 2 * Math.atan(18 / (p.lens * aspect)) * degree
      camera.updateProjectionMatrix()
    }
    art.update(take, p, rig.orbitPoint(take, p), ui.rest, !!hand && !!ui.before)
    if (detail && ui.before) {
      if (propHidden(detail)) art.star.visible = false
      const { joint, zoom, gauge } = detail
      const measured =
        edited && hand && gauge
          ? alignedHands(
              handPoints(rig.skin, hand),
              edited,
              hand,
              gauge.finger,
              this.width,
              this.height,
              zoom,
              ui.eye === 'orbit'
                ? camera.getWorldDirection(new Vector3()).negate()
                : undefined,
            )
          : pair
      if (measured) {
        this.renderer.render(
          art.world,
          measured.lens(active ? 'after' : 'before'),
        )
        if (active) this.reset = false
        return measured
      }
      const center = rig.skin.point(joint)
      if (joint === 'Head') center.y += 0.09
      if (isHand(joint)) center.lerp(rig.skin.point(joint + 'Middle1'), 0.72)
      inspectCamera(
        this.loupe,
        active ? this.loupe.quaternion : camera.quaternion,
        center,
        aspect < 1 ? aspect * 2 : aspect / 2,
        zoom,
      )
      this.renderer.render(art.world, this.loupe)
    } else this.renderer.render(art.world, camera)
    if (active) this.reset = false
    return undefined
  }
  private draw() {
    cancelAnimationFrame(this.request)
    this.request = 0
    if (this.disposed) return
    const r = this.renderer
    const { before, take, split, detail, pairAspect } = this.ui
    const separate = !!(detail || pairAspect)
    let gauge: HandGauge | undefined
    try {
      if (before) {
        const x = Math.round((this.width * split) / 100)
        const bounds: { before: Region; after: Region } = separate
          ? inspectionRegions(this.width, this.height)
          : ({
              before: [0, 0, x, this.height],
              after: [x, 0, this.width - x, this.height],
            } as const)
        r.setScissorTest(true)
        r.setScissor(...bounds.before)
        if (separate) r.setViewport(...bounds.before)
        const player = this.player(before)
        if (player) gauge = this.render(before, false, undefined, player)
        else r.clear()
        r.setScissor(...bounds.after)
        if (separate) r.setViewport(...bounds.after)
      }
      this.render(take, true, gauge)
    } finally {
      if (separate) r.setViewport(0, 0, this.width, this.height)
      r.setScissorTest(false)
    }
    this.markers()
    if (gauge) {
      if (detail?.gauge?.bones)
        drawHandGauge(this.paint, gauge, getComputedStyle(this.canvas))
      this.ui.onMeasure?.(gauge.mm)
    }
  }
  private markers() {
    const { paint: g, width: w, height: h, ui } = this
    g.clearRect(0, 0, w, h)
    this.hits = []
    if (ui.contactMode && !ui.before) {
      this.hits = contactMarkers(
        g,
        this.camera,
        w,
        h,
        ui.take,
        ui.frame,
        ui.contactMode.point,
      )
      return
    }
    if (ui.overlay === 'none' || ui.before) return
    const accent = getComputedStyle(this.canvas)
      .getPropertyValue('--stage-handle')
      .trim()
    const pts = new Map<Joint, Hit>()
    for (const key of joints) {
      if (ui.overlay === 'hands' && !isHand(key)) continue
      const v = this.rig.skin.point(key).project(this.camera)
      if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1)
        continue
      const hit = { key, x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2 }
      this.hits.push(hit)
      pts.set(key, hit)
    }
    g.lineCap = 'round'
    for (const [a, b] of links) {
      const p = pts.get(a),
        q = pts.get(b)
      if (!p || !q) continue
      g.beginPath()
      g.moveTo(p.x, p.y)
      g.lineTo(q.x, q.y)
      g.lineWidth = 4
      g.strokeStyle = 'rgba(4,16,30,0.46)'
      g.stroke()
      g.lineWidth = 1.7
      g.strokeStyle =
        ui.joint === a || ui.joint === b ? accent : 'rgba(232,248,255,0.89)'
      g.stroke()
    }
    for (const { key, x, y } of this.hits) {
      const selected = key === ui.joint
      const handle = isHand(key) && ui.overlay === 'hands'
      const radius = selected ? 6 : handle ? 5 : 3.3
      g.fillStyle = selected ? accent : '#f5fbff'
      g.beginPath()
      g.arc(x, y, radius, 0, 2 * Math.PI)
      g.lineWidth = 2
      g.strokeStyle = '#142f3d'
      g.stroke()
      g.fill()
      if (selected || handle) {
        g.beginPath()
        g.arc(x, y, radius + 4, 0, 2 * Math.PI)
        g.lineWidth = selected ? 2 : 1.25
        g.strokeStyle = selected ? '#f5fbff' : accent
        g.stroke()
      }
    }
  }
  private pointer(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    return new Vector2(e.clientX - rect.left, e.clientY - rect.top)
  }
  private hit(e: PointerEvent) {
    const v = this.pointer(e)
    let best = e.pointerType === 'touch' ? 23 : 14
    let point: Hit | undefined
    for (const hit of this.hits) {
      const distance = Math.hypot(hit.x - v.x, hit.y - v.y)
      if (distance < best) {
        point = hit
        best = distance
      }
    }
    return point
  }
  private onPlane(e: PointerEvent, plane: Plane) {
    const v = this.pointer(e)
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2((2 * v.x) / this.width - 1, 1 - (2 * v.y) / this.height),
      this.camera,
    )
    return ray.ray.intersectPlane(plane, new Vector3())
  }
  private down = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return
    const hit = this.hit(event)
    if (!hit) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const { ui } = this
    if (hit.anchor) ui.contactMode?.pick(hit.anchor.target)
    else ui.select(hit.key)
    this.canvas.focus({ preventScroll: true })
    if (ui.rest || !(hit.anchor?.editable ?? isHand(hit.key)) || !ui.writable)
      return
    const anchor = hit.anchor?.world.clone() ?? this.rig.skin.point(hit.key)
    const plane = new Plane().setFromNormalAndCoplanarPoint(
      hit.anchor && hit.anchor.target.lane !== 'grasp'
        ? new Vector3(0, 1, 0)
        : this.camera.getWorldDirection(new Vector3()),
      anchor,
    )
    const point = this.onPlane(event, plane)
    if (!point) return
    this.drag = {
      target: hit.anchor?.target,
      id: event.pointerId,
      seq: ++dragSequence,
      eye: ui.eye,
      at: ui.frame,
      side: hit.key === 'LeftHand' ? 'L' : 'R',
      plane,
      offset: anchor.sub(point),
    }
    this.controls.enabled = false
    this.canvas.setPointerCapture(event.pointerId)
  }
  private move = (event: PointerEvent) => {
    const d = this.drag
    if (!d || d.id !== event.pointerId) {
      this.canvas.style.cursor = this.hit(event)
        ? 'pointer'
        : this.controls.enabled
          ? 'grab'
          : 'default'
      return
    }
    const dest = this.onPlane(event, d.plane)
    if (!dest) return
    this.canvas.style.cursor = 'grabbing'
    if (d.target) {
      this.ui.contactMode?.move(d.target, dest.add(d.offset), d.seq)
      return
    }
    const controls = this.rig.reach(
      this.ui.take,
      d.at,
      d.side,
      dest.add(d.offset),
    )
    if (Object.keys(controls).length) this.ui.reach(controls, d.seq)
    this.schedule()
  }
  private end = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.release()
  }
  private release() {
    const drag = this.drag
    this.drag = undefined
    if (drag && this.canvas.hasPointerCapture(drag.id))
      this.canvas.releasePointerCapture(drag.id)
    this.controls.enabled = this.ui.eye === 'orbit'
  }
  // Reuse this context for visible storyboard cards. A throwaway camera keeps orbit
  // and shot transforms intact. Copy pixels before repainting the main view.
  thumbnail(take: PerformanceTake, card: HTMLCanvasElement, aspect: number) {
    if (this.disposed || this.drag || !this.width || !this.height) return false
    const ctx = card.getContext('2d')
    if (!ctx) return false
    const { renderer: r, rig, art } = this
    const w = Math.min(
      320,
      this.width * this.ratio,
      this.height * this.ratio * aspect,
    )
    const h = w / aspect
    const camera = new PerspectiveCamera(42, aspect, 0.012, 120)
    const p = rig.pose(take, Math.round((take.frames - 1) * 0.63))
    try {
      frameCamera(camera, p, aspect)
      art.update(take, p, rig.orbitPoint(take, p), false)
      r.setViewport(0, 0, w / this.ratio, h / this.ratio)
      r.render(art.world, camera)
      card.width = Math.round(w)
      card.height = Math.round(h)
      ctx.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, w, h)
      return true
    } finally {
      r.setViewport(0, 0, this.width, this.height)
      this.draw()
    }
  }
  check(take: PerformanceTake, aspect: number) {
    if (this.disposed) return
    const { rig } = this
    let work: ReturnType<typeof framing> | undefined
    return () => {
      if (this.disposed) return
      if (this.drag) return null
      const { ui } = this
      try {
        work ??= framing(rig, take, aspect, this.art.star)
        const risks = work.advance(12)
        return risks
          ? {
              risks,
              minimum: work.minimum,
              probe: work.probe,
              anchors: work.anchors,
              positions: work.positions,
            }
          : null
      } finally {
        rig.pose(
          ui.take,
          ui.frame,
          ui.overlay === 'weight' ? ui.joint : null,
          ui.rest,
        )
      }
    }
  }
  layers(size: readonly [number, number]) {
    const { ui, rig, art, renderer } = this
    if (this.disposed || this.drag || ui.before || ui.rest)
      throw new Error('no_preview')
    this.draw()
    const camera = this.camera.clone()
    const aspect = size[0] / size[1]
    try {
      const p = rig.pose(ui.take, ui.frame)
      if (ui.eye === 'shot') frameCamera(camera, p, aspect)
      else {
        camera.aspect = aspect
        camera.fov = 2 * Math.atan(18 / (p.lens * aspect)) * degree
        camera.updateProjectionMatrix()
      }
      art.update(ui.take, p, rig.orbitPoint(ui.take, p), false)
      return renderPlates(renderer, camera, art, rig.skin, size)
    } finally {
      renderer.setDrawingBufferSize(this.width, this.height, this.ratio)
      this.draw()
    }
  }
  capture() {
    this.draw()
    return new Promise<Blob>((resolve, reject) =>
      this.canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('no_preview'))),
        'image/png',
      ),
    )
  }
  destroy() {
    this.disposed = true
    this.remote.abort()
    this.release()
    this.controls.removeEventListener('change', this.schedule)
    this.controls.dispose()
    this.observer.disconnect()
    cancelAnimationFrame(this.request)
    this.rig.skin.destroy()
    this.beside()
    this.art.dispose()
    this.env.dispose()
    this.renderer.dispose()
  }
}
