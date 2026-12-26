import {
  Bone,
  BufferAttribute,
  Color,
  Float32BufferAttribute,
  Group,
  LoadingManager,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type CanvasTexture,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  joints,
  type Joint,
  type PerformanceTake,
} from '@/api/creative-performance'
import { isSample, stageAPI, type StageRig } from '@/api/creative-stage'
import {
  cutCloth,
  sheetOf,
  type Pictures,
  type Sheet,
} from '@/pages/creative/stage/cloth'
import { bound } from '@/pages/creative/stage/curves'
import { seams, weldNormals } from '@/pages/creative/stage/seam-normals'

type Outfit = PerformanceTake['look']
type Part = SkinnedMesh<
  BufferGeometry,
  MeshStandardMaterial | MeshBasicMaterial
>
interface Layer {
  mesh: Part
  fabric: MeshStandardMaterial
  tint: Color
  rest: Float32Array
  weights: Float32Array
  paint: BufferAttribute | undefined
  heat?: BufferAttribute
  part: string
  // A part with a flat sheet can wear a picture. Its own material keeps the program stable.
  sheet?: Sheet
  worn?: MeshStandardMaterial
  shown: MeshStandardMaterial
  welded?: BufferAttribute
}
// What a part can wear, with the figure's own finish as percentages.
export type Fabric = {
  part: string
  sheet: Sheet
  metal: number
  rough: number
}
const tint = {
  jade: [0xffffff, 0xffffff, 0xffffff],
  plum: [0xae506b, 0x71384c, 0xffbd88],
  ivory: [0xe8ddc1, 0xebe0cf, 0x9e7045],
} as const
const colors = [0x172334, 0x2858ab, 0x26ceb6, 0xffdc6b, 0xf2483d].map(
  (c) => new Color(c),
)

export const weightScale =
  'linear-gradient(to right, ' +
  colors.map((c) => '#' + c.getHexString()).join(',') +
  ')'
export function colorWeight(value: number, into: Color) {
  const t = bound(value * 4, 0, 4),
    k = Math.min(3, Math.floor(t))
  return into.copy(colors[k]).lerp(colors[k + 1], t - k)
}

// Mesh and bind anchors share one spatial map. Never derive a new rest shape from an animated pose.
function shape(p: Vector3, look: Outfit) {
  const { x, y, z } = p
  const face = bound((y - 1.54) / 0.07, 0, 1) * bound((z + 0.105) / 0.083, 0, 1)
  const arm = bound((y - 0.94) / 0.205, 0, 1) * bound((1.52 - y) / 0.115, 0, 1)
  const pony = bound((-z - 0.03) / 0.15, 0, 1) * bound((y - 1.35) / 0.14, 0, 1)
  const length = pony * (look.hair / 100 - 1)
  p.x +=
    Math.sign(x) *
    bound(Math.abs(x) - 0.036, 0, 0.158) *
    arm *
    (look.shoulders / 100 - 1)
  p.x += x * (face * (look.face / 100 - 1) + length * 0.58)
  p.z += (z + 0.024) * length
  p.y = ((y + (y - 1.756) * length) * look.height) / 100
  return p
}

const adjustable = new Set<string>(joints)
export async function readActor(
  pid: string,
  rig: string,
  source?: StageRig,
  signal?: AbortSignal,
) {
  if (source && source.rig !== rig) throw new Error('invalid_rig')
  const wanted = source ?? (isSample(rig) ? rig : null)
  if (!wanted) throw new Error('invalid_rig')
  const manager = new LoadingManager()
  // Registered humanoids are self-contained GLBs. No texture, buffer or extension may fetch a URL.
  manager.setURLModifier(() => {
    throw new Error('external_resource')
  })
  const bytes = await stageAPI.model(pid, wanted, signal)
  signal?.throwIfAborted()
  const { scene, parser } = await new GLTFLoader(manager).parseAsync(bytes, '')
  // A node may be named after its owner. The render service addresses parts by mesh name.
  const { meshes } = parser.json as { meshes: { name?: string }[] }
  scene.traverse((obj) => {
    const index = parser.associations.get(obj)?.meshes
    if (obj instanceof Mesh && index !== undefined)
      obj.userData.part = meshes[index]?.name
  })
  return new ActorSkin(scene, rig)
}
export class ActorSkin {
  readonly bones = new Map<string, Bone>()
  readonly base = new Map<string, Vector3>()
  readonly layers: Layer[] = []
  readonly soleOffset = { L: 0, R: 0 }
  readonly skeleton: Skeleton
  private readonly heatMaterial = new MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
    side: 2,
  })
  private readonly original = new Map<string, Vector3>()
  private shapeKey = ''
  private morphKey = ''
  private styleKey = ''
  private weightKey = ''
  private focus: Joint | null = null
  private pictures: Pictures = new Map()
  private readonly cloth = new Map<
    string,
    { picture: ImageBitmap; texture: CanvasTexture }
  >()
  // Changes when a picture arrives or leaves, so a posed take is dressed again.
  revision = 0

  constructor(
    readonly root: Group,
    rig = 'humanoid',
  ) {
    root.name = rig
    root.updateMatrixWorld(true)
    const meshes: Part[] = []
    root.traverse((obj) => {
      if (obj instanceof Bone) {
        this.bones.set(obj.name, obj)
        this.original.set(obj.name, obj.getWorldPosition(new Vector3()))
      }
      if (
        obj instanceof SkinnedMesh &&
        obj.material instanceof MeshStandardMaterial
      )
        meshes.push(obj)
    })
    if (!meshes.length || joints.some((k) => !this.bones.has(k)))
      throw new Error('invalid_rig')
    // GLTFExporter takes bones[0] as the skin's common root. Files may order joints differently.
    const order = [
      this.get('Hips'),
      ...Array.from(this.bones.values()).filter((v) => v.name !== 'Hips'),
    ]
    this.skeleton = new Skeleton(order)
    const oldSkins = new Set<Skeleton>()
    for (const mesh of meshes) {
      oldSkins.add(mesh.skeleton)
      const indices = mesh.geometry.getAttribute('skinIndex')
      const remap = mesh.skeleton.bones.map((bone) => order.indexOf(bone))
      if (remap.includes(-1)) throw new Error('invalid_rig')
      for (let i = 0; i < indices.count; i++)
        for (let j = 0; j < 4; j++)
          indices.setComponent(i, j, remap[indices.getComponent(i, j)])
      indices.needsUpdate = true
      const geom = mesh.geometry
      const fabric = mesh.material as MeshStandardMaterial
      this.layers.push({
        mesh,
        fabric,
        tint: fabric.color.clone(),
        rest: new Float32Array(geom.getAttribute('position').array),
        weights: new Float32Array(geom.getAttribute('skinWeight').array),
        paint: geom.getAttribute('color') as BufferAttribute,
        part: String(mesh.userData.part ?? mesh.name),
        sheet: geom.hasAttribute('uv')
          ? sheetOf(mesh.userData.surface)
          : undefined,
        shown: fabric,
        welded: seams(geom),
      })
      mesh.frustumCulled = false
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.bind(this.skeleton, new Matrix4())
    }
    for (const skin of oldSkins) skin.dispose()
  }
  get(key: string) {
    const bone = this.bones.get(key)
    if (!bone) throw new Error('invalid_rig')
    return bone
  }
  point(key: string) {
    return this.get(key).getWorldPosition(new Vector3())
  }
  reset() {
    for (const [key, bone] of this.bones) {
      bone.position.copy(this.base.get(key)!)
      bone.quaternion.identity()
      bone.scale.setScalar(1)
    }
  }
  private refit(take: PerformanceTake, shapeChanged: boolean) {
    const { look, bind } = take
    const absolute = new Map<string, Vector3>()
    for (const [key, point] of this.original) {
      const anchor = shape(point.clone(), look)
      const v = adjustable.has(key) ? bind[key as Joint] : null
      if (v) anchor.addScaledVector(new Vector3(v.x, v.y, v.z), 0.001)
      absolute.set(key, anchor)
    }
    // Counter-translate descendants. Changing an elbow pivot must not drift the wrist.
    for (const [key, bone] of this.bones) {
      const local = absolute.get(key)!.clone()
      if (bone.parent instanceof Bone)
        local.sub(absolute.get(bone.parent.name)!)
      this.base.set(key, local)
    }
    this.reset()
    this.root.updateMatrixWorld(true)
    this.skeleton.calculateInverses()
    if (!shapeChanged) return
    const v = new Vector3()
    for (const { mesh, rest, welded } of this.layers) {
      const g = mesh.geometry,
        position = g.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        shape(v.fromArray(rest, i * 3), look)
        position.setXYZ(i, v.x, v.y, v.z)
      }
      position.needsUpdate = true
      if (welded) weldNormals(g, welded)
      else g.computeVertexNormals()
      g.computeBoundingSphere()
    }
  }
  private reweight(take: PerformanceTake) {
    // Bias shared influences only. A vertex never acquires a non-local joint by accident.
    const gain = this.skeleton.bones.map((b) =>
      Math.pow(2, (take.bind[b.name as Joint]?.influence ?? 0) / 30),
    )
    for (const { mesh, weights } of this.layers) {
      const w = mesh.geometry.getAttribute('skinWeight')
      if (gain.every((v) => v === 1)) {
        w.array.set(weights)
        w.needsUpdate = true
        continue
      }
      const j = mesh.geometry.getAttribute('skinIndex')
      for (let i = 0; i < w.count; i++) {
        const k = i * 4
        const a = weights[k] * gain[j.getX(i)],
          b = weights[k + 1] * gain[j.getY(i)],
          c = weights[k + 2] * gain[j.getZ(i)],
          d = weights[k + 3] * gain[j.getW(i)]
        const total = a + b + c + d || 1
        w.setXYZW(i, a / total, b / total, c / total, d / total)
      }
      w.needsUpdate = true
    }
  }
  // Use visible, weighted rest geometry only. This matches the native rig after
  // changing height, footwear visibility or skin weights and never samples a pose.
  private calibrateFeet(height: number) {
    const feet = this.skeleton.bones.map((b) => {
      if (b.name === 'LeftFoot' || b.name === 'LeftToeBase') return 1
      if (b.name === 'RightFoot' || b.name === 'RightToeBase') return 2
      return 0
    })
    let left = Infinity,
      right = Infinity
    for (const { mesh } of this.layers) {
      if (!mesh.visible) continue
      const g = mesh.geometry,
        p = g.getAttribute('position'),
        w = g.getAttribute('skinWeight'),
        j = g.getAttribute('skinIndex')
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i)
        if (y >= left && y >= right) continue
        let l = 0,
          r = 0
        for (let k = 0; k < 4; k++) {
          const side = feet[j.getComponent(i, k)]
          if (side === 1) l += w.getComponent(i, k)
          if (side === 2) r += w.getComponent(i, k)
        }
        if (l >= 0.85) left = Math.min(left, y)
        if (r >= 0.85) right = Math.min(right, y)
      }
    }
    const fallback = (0.004 * height) / 100
    this.soleOffset.L = Number.isFinite(left) ? -left : fallback
    this.soleOffset.R = Number.isFinite(right) ? -right : fallback
  }
  private visualize(joint: Joint | null) {
    const idx = joint ? this.skeleton.bones.indexOf(this.get(joint)) : -1
    const c = new Color()
    for (const layer of this.layers) {
      const { mesh, paint, shown } = layer
      const g = mesh.geometry
      if (idx === -1) {
        mesh.material = shown
        if (paint) g.setAttribute('color', paint)
        else g.deleteAttribute('color')
        continue
      }
      const w = g.getAttribute('skinWeight'),
        j = g.getAttribute('skinIndex')
      const heat = (layer.heat ??= new Float32BufferAttribute(
        new Float32Array(w.count * 3),
        3,
      ))
      for (let i = 0; i < w.count; i++) {
        let strength = 0
        for (let k = 0; k < 4; k++)
          if (j.getComponent(i, k) === idx) strength += w.getComponent(i, k)
        colorWeight(strength, c)
        heat.setXYZ(i, c.r, c.g, c.b)
      }
      heat.needsUpdate = true
      g.setAttribute('color', heat)
      mesh.material = this.heatMaterial
    }
    this.focus = joint
  }
  get fabrics(): Fabric[] {
    return this.layers.flatMap(({ part, sheet, fabric }) =>
      sheet
        ? [
            {
              part,
              sheet,
              metal: Math.round(fabric.metalness * 100),
              rough: Math.round(fabric.roughness * 100),
            },
          ]
        : [],
    )
  }
  wear(pictures: Pictures) {
    const same =
      pictures.size === this.pictures.size &&
      Array.from(pictures).every(([id, v]) => this.pictures.get(id) === v)
    this.pictures = pictures
    if (same) return
    this.revision++
    for (const [key, { picture, texture }] of this.cloth) {
      if (pictures.get(key.slice(key.indexOf('|') + 1)) === picture) continue
      texture.dispose()
      this.cloth.delete(key)
    }
  }
  private cut(part: string, sheet: Sheet, id: string) {
    const picture = this.pictures.get(id)
    if (!picture) return
    const key = part + '|' + id
    const texture = this.cloth.get(key)?.texture ?? cutCloth(picture, sheet)
    this.cloth.set(key, { picture, texture })
    return texture
  }
  // Until its picture has arrived a part keeps the figure's own look.
  private dress(layer: Layer, look: Outfit) {
    const { fabric, sheet, part } = layer
    layer.shown = fabric
    const item = look.surfaces?.find((s) => s.part === part)
    const map = item && sheet && this.cut(part, sheet, item.image)
    if (!map) return
    const worn = (layer.worn ??= fabric.clone())
    worn.color.setHex(0xffffff)
    worn.vertexColors = false
    worn.map = map
    worn.metalness =
      item.metallic === undefined ? fabric.metalness : item.metallic / 100
    worn.roughness =
      item.roughness === undefined ? fabric.roughness : item.roughness / 100
    layer.shown = worn
  }
  configure(take: PerformanceTake, heat: Joint | null) {
    const look = take.look
    const style = JSON.stringify([
      look.palette,
      look.armor,
      look.scarf,
      look.surfaces,
      this.revision,
    ])
    const dressed = style !== this.styleKey
    if (dressed) {
      this.styleKey = style
      for (const layer of this.layers) {
        const { mesh, fabric, tint: original } = layer
        const name = fabric.name
        mesh.visible =
          (!name.endsWith('Banner') || look.scarf) &&
          (!name.endsWith('Plate') || look.armor)
        const idx = ['Jade', 'Armor', 'Gold'].findIndex((k) =>
          name.startsWith(k),
        )
        fabric.color.copy(original)
        if (idx >= 0 && look.palette !== 'jade') {
          fabric.color.setHex(tint[look.palette][idx])
          if (fabric.vertexColors)
            fabric.color.multiplyScalar(idx === 0 ? 6 : 2.9)
        }
        this.dress(layer, look)
        if (!this.focus) mesh.material = layer.shown
      }
    }
    const shapeID = JSON.stringify([
      look.height,
      look.shoulders,
      look.face,
      look.hair,
    ])
    const signature = JSON.stringify([
      shapeID,
      ...joints.map((k) => {
        const b = take.bind[k]
        return b && [b.x, b.y, b.z]
      }),
    ])
    const gain = JSON.stringify(joints.map((k) => take.bind[k]?.influence ?? 0))
    const reshape = this.shapeKey !== signature
    const weight = gain !== this.weightKey
    if (reshape) {
      this.refit(take, shapeID !== this.morphKey)
      this.morphKey = shapeID
      this.shapeKey = signature
    }
    if (weight) {
      this.reweight(take)
      this.weightKey = gain
    }
    if (reshape || weight || dressed) this.calibrateFeet(look.height)
    if (heat !== this.focus || (weight && heat)) this.visualize(heat)
    return reshape
  }
  destroy() {
    for (const { mesh, fabric, worn } of this.layers) {
      mesh.geometry.dispose()
      fabric.dispose()
      worn?.dispose()
    }
    for (const { texture } of this.cloth.values()) texture.dispose()
    this.heatMaterial.dispose()
    this.skeleton.dispose()
    this.root.removeFromParent()
  }
}
