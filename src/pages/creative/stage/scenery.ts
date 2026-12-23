import {
  AdditiveBlending,
  AmbientLight,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
  type PerspectiveCamera,
} from 'three'
import type { PerformanceTake } from '@/api/creative-performance'
import type { Pose } from '@/pages/creative/stage/curves'

const rad = Math.PI / 180
const full = 2 * Math.PI
const { sin, cos } = Math
const metal = (color: number, reflect = 0.7, roughness = 0.33) =>
  new MeshStandardMaterial({ color, metalness: reflect, roughness })
const unlit = (color: number, brightness = 1) =>
  new MeshBasicMaterial({
    color: new Color(color).multiplyScalar(brightness),
    side: DoubleSide,
  })
function place(
  parent: Object3D,
  geo: BufferGeometry,
  mat: Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
function ring(
  parent: Object3D,
  mat: Material,
  r: number,
  d: number,
  h: number,
  gallery = false,
) {
  const mesh = place(
    parent,
    new TorusGeometry(
      r,
      d,
      8,
      r > 0.3 ? 128 : 64,
      gallery ? 1.4 * Math.PI : full,
    ),
    mat,
    0,
    h,
  )
  mesh.rotateX(-Math.PI / 2)
  if (gallery) mesh.rotateZ(-0.2 * Math.PI)
  return mesh
}
function pedestal() {
  const base = new Group()
  const stone = metal(0x263945, 0.32, 0.28),
    gold = metal(0xd9994e)
  const quartz = metal(0x66eccd)
  quartz.emissive.setHex(0x2b9078)
  for (const [h0, h1, r0, r1, m] of [
    [0, 0.058, 0.208, 0.187, stone],
    [0.058, 0.071, 0.184, 0.18, gold],
    [0.071, 0.934, 0.117, 0.086, stone],
    [0.934, 0.952, 0.115, 0.122, gold],
    [0.952, 1, 0.157, 0.174, stone],
  ] as const) {
    const piece = place(
      base,
      new CylinderGeometry(r1, r0, h1 - h0, 12),
      m,
      0,
      (h0 + h1) / 2,
    )
    piece.castShadow = true
    piece.receiveShadow = true
  }
  ring(base, gold, 0.147, 0.003, 1)
  ring(base, quartz, 0.075, 0.002, 1)
  return base
}
function constellation(parent: Group) {
  const brass = metal(0xd9994e),
    gilt = metal(0xf9d792)
  gilt.emissive.setHex(0x88632b)
  for (const [r, d, x, y, m] of [
    [0.082, 0.004, 1.44, 0, gilt],
    [0.069, 0.006, 0.14, 0.65, brass],
    [0.057, 0.003, 1.14, 1.45, gilt],
    [0.088, 0.0018, 0.1, -0.21, brass],
  ] as const) {
    const halo = ring(parent, m, r, d, 0)
    // Blender rotates each torus by Ry(y) Rx(x) in the local Z-up frame.
    // Map +Y to -Z before the rig's own animation, keeping the pole pins
    // aligned with the outer arc during the shot and the offline review.
    halo.rotation.set(x - Math.PI / 2, 0, -y, 'ZXY')
  }
  const center = metal(0x55ffe1, 0.25, 0.22)
  center.emissive.setHex(0x6affdf).multiplyScalar(2.4)
  place(parent, new IcosahedronGeometry(0.037, 3), center)
  for (const sign of [-1, 1])
    place(parent, new IcosahedronGeometry(0.0095, 3), gilt, 0, 0.087 * sign)
  parent.add(new PointLight(0x70ffe4, 0.08, 1.45))
}
export function placeStar(target: Object3D, spot: Vector3, p: Pose) {
  target.position.copy(spot)
  target.rotation.set(19 * rad, p.orb * rad, -p.orb * 0.4 * rad, 'YXZ')
}

function hills(parent: Group, rand: () => number, warm: boolean) {
  const palette = warm
    ? [0x826775, 0x594050, 0x362b42]
    : [0x50768e, 0x2b5875, 0x173c53]
  for (const [i, tint] of palette.entries()) {
    const positions: number[] = [],
      faces: number[] = []
    const count = 768
    for (let j = 0; j < count; j++) {
      const a = (full * j) / count
      const radius = 21.6 - 3 * i + 0.3 * cos(4 * a + i)
      const h = Math.max(
        -0.32,
        3.25 -
          1.14 * i +
          0.96 * cos(8 * a + i) +
          0.34 * cos(21 * a) +
          0.25 * sin(46 * a) +
          0.23 * rand(),
      )
      for (const [r, y] of [
        [radius, h],
        [radius - 0.67, 0.31 * h - 0.45],
        [radius - 1.15, -6],
      ]) {
        positions.push(r * sin(a), y, -r * cos(a))
      }
      for (const k of [0, 1]) {
        const u = 3 * j + k,
          v = 3 * ((j + 1) % count) + k
        faces.push(u, v, v + 1, u, v + 1, u + 1)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(faces)
    geometry.computeVertexNormals()
    const m = unlit(tint, 0.94)
    place(parent, geometry, m)
  }
}
function terrace(parent: Group, night: boolean) {
  let seed = 46
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const gold = metal(0xce995d),
    moon = unlit(night ? 0xffaf56 : 0xffe6bc, 2.7)
  place(parent, new SphereGeometry(1.42, 64, 32), moon, 7.42, 4.61, -27)
  if (night)
    place(
      parent,
      new SphereGeometry(1.27, 64, 32),
      unlit(0x180f26),
      7.14,
      4.42,
      -25.1,
    )
  for (const r of [1.74, 1.84])
    place(parent, new TorusGeometry(r, 0.012, 6, 128), moon, 7.42, 4.61, -27)
  hills(parent, rand, night)
  const dots: number[] = []
  for (let i = 0; i < 330; i++) {
    const a = full * rand(),
      r = i < 250 ? 31 : 12.7
    dots.push(
      sin(a) * r,
      i < 250 ? 3.2 + rand() * 12 : -0.25 + 1.13 * rand(),
      -cos(a) * r,
    )
    rand() // The offline renderer uses this sample to size the stars.
  }
  const points = new BufferGeometry()
  points.setAttribute('position', new Float32BufferAttribute(dots, 3))
  parent.add(
    new Points(
      points,
      new PointsMaterial({
        color: 0xffd49d,
        size: 1.6,
        sizeAttenuation: false,
        blending: AdditiveBlending,
        transparent: true,
      }),
    ),
  )
  for (const z of [0.12, 0.39, 0.42])
    ring(parent, gold, 2.91, z === 0.39 ? 0.006 : 0.018, z, true)
  for (const r of [0.633, 0.69, 1.34, 1.38, 2.88])
    ring(parent, gold, r, 0.004, 0.001)
  const stakes = new BufferGeometry(),
    pos: number[] = [],
    idx: number[] = []
  for (let j = 0; j < 8; j++) {
    pos.push(
      cos((j * full) / 8),
      0,
      sin((j * full) / 8),
      cos((j * full) / 8),
      1,
      sin((j * full) / 8),
    )
    const u = j * 2,
      v = (u + 2) % 16
    idx.push(u, u + 1, v, v, u + 1, v + 1)
  }
  stakes.setAttribute('position', new Float32BufferAttribute(pos, 3))
  stakes.setIndex(idx)
  stakes.computeVertexNormals()
  const columns = new InstancedMesh(stakes, gold, 40)
  const beacons = new InstancedMesh(
    new IcosahedronGeometry(0.029, 2),
    unlit(0xffcc8c, 4),
    8,
  )
  columns.count = 0
  beacons.count = 0
  for (let i = 0; i < 40; i++) {
    if (i > 14 && i < 26) continue
    const main = i % 5 === 0,
      a = (i * full) / 40,
      x = sin(a) * 2.91,
      z = -cos(a) * 2.91
    const r = main ? 0.027 : 0.011
    columns.setMatrixAt(
      columns.count++,
      new Matrix4().makeScale(r, main ? 0.57 : 0.43, r).setPosition(x, 0, z),
    )
    if (main)
      beacons.setMatrixAt(
        beacons.count++,
        new Matrix4().makeTranslation(x, 0.62, z),
      )
  }
  parent.add(columns, beacons)
  const marks = new InstancedMesh(stakes, gold, 112)
  for (let i = 0; i < 112; i++) {
    const a = (i * full) / 112
    const length = i % 7 ? 0.039 : 0.105
    marks.setMatrixAt(
      i,
      new Matrix4()
        .makeRotationY(-a)
        .multiply(new Matrix4().makeScale(0.002, 0.002, length / 2))
        .setPosition(
          sin(a) * (0.7 + length / 2),
          0.001,
          -cos(a) * (0.7 + length / 2),
        ),
    )
  }
  parent.add(marks)
}

function environment(kind: PerformanceTake['set']) {
  const set = new Group()
  const neutral = kind === 'cyclorama',
    night = kind === 'eclipse'
  const ground = metal(
    neutral ? 0x98999f : night ? 0x291d33 : 0x152737,
    0.25,
    0.4,
  )
  ground.envMapIntensity = 0.2
  const floor = place(set, new CircleGeometry(neutral ? 75 : 3.15, 128), ground)
  floor.rotateX(-Math.PI / 2)
  floor.receiveShadow = true
  if (!neutral) terrace(set, night)
  const sky = new ShaderMaterial({
    side: DoubleSide,
    depthWrite: false,
    uniforms: {
      sky: {
        value: new Color(neutral ? 0x728498 : night ? 0x261739 : 0x14294e),
      },
      horizon: {
        value: new Color(neutral ? 0xc6cbd3 : night ? 0xdf876c : 0x6491a3),
      },
    },
    vertexShader:
      'varying float altitude;void main(){altitude=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: [
      'varying float altitude;uniform vec3 sky;uniform vec3 horizon;void main(){',
      'gl_FragColor=vec4(mix(horizon,sky,smoothstep(0.035,0.32,altitude)),1.);',
      '#include <tonemapping_fragment>',
      '#include <colorspace_fragment>',
      '}',
    ].join('\n'),
  })
  place(set, new SphereGeometry(55, 32, 24), sky).renderOrder = -1
  return set
}

export function frameCamera(
  camera: PerspectiveCamera,
  p: Pose,
  aspect: number,
) {
  const az = p.orbit * rad,
    el = p.elevation * rad
  const target = new Vector3(p.pan / 100, p.target / 100, 0)
  camera.aspect = aspect
  camera.fov = (2 * Math.atan(18 / (p.lens * aspect))) / rad
  camera.position
    .set(sin(az) * cos(el), sin(el), cos(az) * cos(el))
    .multiplyScalar(p.distance / 100)
    .add(target)
  camera.lookAt(target)
  camera.rotateZ(p.bank * rad)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return target
}

export class Scenery {
  readonly world = new Scene()
  readonly star = new Group()
  readonly pedestal = pedestal()
  readonly key = new DirectionalLight(0xfff1df, 2)
  private rim = new DirectionalLight(0xffc380, 2)
  private environments = new Map<string, Group>()
  private slate = new Color(0x293440)
  constructor() {
    constellation(this.star)
    const bounce = new DirectionalLight(0xacdaff, 0.62)
    bounce.position.set(-1.36, 0.67, 1.75)
    const edge = new DirectionalLight(0x89c5ff, 2.15)
    edge.position.set(1.35, 1, -1.1)
    this.rim.position.set(-1.45, 1.36, -1.42)
    this.key.target.position.y = 1.14
    this.key.castShadow = true
    this.key.shadow.mapSize.set(1024, 1024)
    this.key.shadow.normalBias = 0.003
    this.key.shadow.bias = -0.00035
    Object.assign(this.key.shadow.camera, {
      near: 0.05,
      far: 9,
      left: -2.2,
      right: 2.2,
      bottom: -2.2,
      top: 2.2,
    })
    this.key.shadow.camera.updateProjectionMatrix()
    this.world.add(
      this.star,
      this.pedestal,
      this.key,
      this.key.target,
      this.rim,
      bounce,
      edge,
      new HemisphereLight(0xdceeff, 0x53484a, 0.67),
      new AmbientLight(0xfceada, 0.16),
    )
  }
  update(
    take: PerformanceTake,
    p: Pose,
    spot: Vector3,
    rest: boolean,
    isolated = false,
  ) {
    if (!this.environments.has(take.set)) {
      const art = environment(take.set)
      this.environments.set(take.set, art)
      this.world.add(art)
    }
    this.world.background = isolated ? this.slate : null
    for (const [name, art] of this.environments)
      art.visible = !isolated && name === take.set
    const grip = take.contacts?.grasp
    this.pedestal.visible = !!grip && !isolated && !rest
    if (grip) {
      this.pedestal.position.set(grip.x / 1000, 0, grip.z / 1000)
      this.pedestal.scale.y = grip.y / 1000 - 0.215
    }
    this.star.visible = take.prop !== 'off' && !rest
    placeStar(this.star, spot, p)
    this.key.position.set(2.5 * sin(p.sun * rad), 3.25, 2.5 * cos(p.sun * rad))
    this.key.intensity = (2.85 * p.power) / 100
    this.rim.color.setHex(take.set === 'eclipse' ? 0xff925b : 0xffc380)
    this.rim.intensity = (2.65 * p.edge) / 100
  }
  dispose() {
    this.world.traverse((obj) => {
      if (obj instanceof Mesh || obj instanceof Points) {
        if (obj instanceof InstancedMesh) obj.dispose()
        obj.geometry.dispose()
        const items = Array.isArray(obj.material)
          ? obj.material
          : [obj.material]
        for (const item of items) item.dispose()
      }
    })
    this.key.shadow.dispose()
    this.world.clear()
  }
}
