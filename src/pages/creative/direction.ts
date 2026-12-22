import type {
  Asset,
  Clip,
  Layer,
  Revision,
  StudioCapabilities,
} from '@/api/creative-document'
import type {
  Direction,
  Shoot,
  ShootAction,
  ShootModel,
  ShootRoute,
} from '@/api/creative-shoots'
import type { EditMark } from '@/api/image-edits'
import { indexCut, type Library } from './timeline'
import {
  defaultMoves,
  initialWindow,
  type Window,
  type Aim,
} from './take-window'

export type Subject = {
  id: string
  number: number
  name: string
  asset?: Asset
  layer?: Layer
  clip?: Clip
  crop?: number
  start: number
  length: number
  size: [number, number]
  locked: boolean
}
export function subjects(
  rev: Revision,
  caps: StudioCapabilities,
  lib: Library,
) {
  const doc = rev.document
  const result: Subject[] = []
  for (const s of indexCut(doc, lib).video) {
    if (!s.asset) continue
    result.push({
      id: s.clip.id,
      name: s.shot.title,
      number: s.index + 1,
      asset: s.asset,
      clip: s.clip,
      start: s.start,
      length: s.clip.frames,
      size: caps.formats[doc.format],
      locked: s.clip.locked,
    })
  }
  doc.board.layers.forEach((layer, i) => {
    if (
      !layer.visible ||
      !layer.opacity ||
      !['image', 'text'].includes(layer.kind)
    )
      return
    const asset = lib.get(layer.asset_id ?? '')
    if (!asset && layer.kind !== 'text') return
    result.push({
      id: layer.id,
      number: i + 1,
      name: asset?.name ?? layer.text,
      layer,
      asset,
      start: 0,
      length: 1,
      size: asset
        ? [asset.properties.width, asset.properties.height]
        : caps.formats[doc.board.format],
      locked: layer.locked,
    })
  })
  return result
}

export type Operation = 'edit' | 'motion' | 'camera' | 'layout'
export type Region = 'mask' | 'markup'
export type Sample = Direction['variants'][number]
export type Ink = {
  marks: EditMark[]
  selected: number
  undo: EditMark[][]
  redo: EditMark[][]
}
export const blankInk = (): Ink => ({
  marks: [],
  selected: -1,
  undo: [],
  redo: [],
})
export interface Setup {
  range: Window
  keys: Aim[]
  crop?: number
  operation: Operation
  modelIds: Partial<Record<'edit' | 'motion' | 'ideas', string>>
  editMode: Direction['mode']
  maskMotion: boolean
  mask: Ink
  markup: Ink
  feather: number
  tool: EditMark['kind']
  width: number
  resolution: Direction['resolution']
  role: 'first' | 'pair' | 'references'
  first: string | null
  last: string | null
  useEnd: boolean
  editRefs: string[]
  motionRefs: string[]
  text: string | null
  samples: Sample[]
  sample: number
}
export const emptySample = (): Sample => ({
  prompt: '',
  caption: null,
  picture_id: null,
})
export function createSetup(source: Subject, frame: number): Setup {
  const range = initialWindow(source.length, frame - source.start)
  const text = source.layer?.kind === 'text' ? source.layer : null
  return {
    range,
    keys: defaultMoves(range),
    operation: text ? 'layout' : 'edit',
    modelIds: {},
    editMode: 'whole',
    maskMotion: false,
    mask: blankInk(),
    markup: blankInk(),
    feather: 16,
    tool: 'box',
    width: 500,
    resolution: '480p',
    role: 'first',
    first: null,
    last: null,
    useEnd: false,
    editRefs: [],
    motionRefs: [],
    text: text?.id ?? null,
    sample: 0,
    samples: [{ ...emptySample(), caption: text?.text ?? null }],
  }
}
export function activeRegion(s: Setup): Region | null {
  if (s.operation === 'edit' && s.editMode !== 'whole') return s.editMode
  return s.operation === 'motion' && s.maskMotion ? 'mask' : null
}
export function forAction(action: ShootAction, models: ShootModel[]) {
  return models.filter((m) =>
    m.routes.some((r) =>
      action === 'edit'
        ? r === 'whole' || r === 'mask' || r === 'markup'
        : action === 'motion'
          ? r === 'first' || r === 'pair' || r === 'references'
          : action === 'ideas' && r === 'ideas',
    ),
  )
}
export function chosen(s: Setup, action: ShootAction, models: ShootModel[]) {
  if (action !== 'edit' && action !== 'motion' && action !== 'ideas') return
  const supported = forAction(action, models)
  return s.modelIds[action]
    ? supported.find((m) => m.id === s.modelIds[action])
    : supported[0]
}

export function selectRoute(
  item: ShootModel,
  s: Setup,
  action: 'edit' | 'motion',
): Partial<Setup> {
  const modelIds = { ...s.modelIds, [action]: item.id }
  if (action === 'motion') {
    const role = item.routes.includes(s.role)
      ? s.role
      : item.routes.includes('first')
        ? 'first'
        : item.routes.includes('pair')
          ? 'pair'
          : 'references'
    return { modelIds, role }
  }
  const editMode = item.routes.includes(s.editMode)
    ? s.editMode
    : item.routes.includes('whole')
      ? 'whole'
      : item.routes.includes('mask')
        ? 'mask'
        : 'markup'
  return { modelIds, editMode }
}

// Send only the visible controls. Switching tools never reuses a hidden mask,
// a second prompt, an old reference role or a previous model selection.
export function submission(
  s: Setup,
  subject: Subject,
  rev: Revision,
  models: ShootModel[],
  language: Direction['language'],
  action: ShootAction = s.operation,
): Direction {
  const edit = action === 'edit',
    layout = action === 'layout',
    motion = action === 'motion'
  const mode = edit || motion ? (activeRegion(s) ?? 'whole') : 'whole'
  const refs = edit
    ? s.editRefs
    : motion && s.role === 'references'
      ? s.motionRefs
      : []
  const model = chosen(s, action, models)
  const text = subject.layer && (edit || layout) ? s.text : null
  const variants = (edit || layout ? s.samples : [s.samples[s.sample]]).map(
    (row) => ({
      prompt: edit || motion || action === 'ideas' ? row.prompt.trim() : '',
      caption: text ? row.caption : null,
      picture_id: layout ? row.picture_id : null,
    }),
  )
  const pair = motion && s.role === 'pair'
  return {
    ...s.range,
    ...(action === 'frame'
      ? { start: s.range.frame, end: s.range.frame + 1 }
      : {}),
    language,
    action,
    revision_id: rev.id,
    target_id: subject.id,
    model_id: model?.id ?? null,
    variants,
    text_id: text,
    mode,
    feather: mode === 'mask' ? s.feather : 0,
    marks:
      mode === 'whole'
        ? []
        : s[mode].marks.map((m) => (motion ? { ...m, note: '' } : m)),
    reference_ids: refs,
    first_id: motion ? s.first : null,
    last_id: pair && !s.useEnd ? s.last : null,
    use_last: pair && s.useEnd,
    resolution: motion ? s.resolution : '480p',
    keys: action === 'camera' ? s.keys : [],
    ...(action === 'camera' && s.crop !== undefined && s.crop !== 500
      ? { crop: s.crop }
      : {}),
  }
}
export function issue(
  d: Direction,
  s: Setup,
  subject: Subject,
  models: ShootModel[],
) {
  if (subject.locked) return 'placement_locked'
  if ((d.action === 'camera' || d.action === 'motion') && d.end - d.start < 2)
    return 'frame_range'
  if (
    d.action === 'layout' &&
    d.variants.some((v) => !v.picture_id && !v.caption?.trim())
  )
    return 'needLayout'
  if (d.text_id && d.variants.some((v) => !v.caption?.trim()))
    return 'needCaption'
  if (d.action === 'motion' || d.action === 'edit' || d.action === 'ideas') {
    const route: ShootRoute =
      d.action === 'edit' ? d.mode : d.action === 'motion' ? s.role : 'ideas'
    if (!models.find((m) => m.id === d.model_id)?.routes.includes(route))
      return 'route_unavailable'
    if (route === 'pair' && !d.last_id && !d.use_last) return 'needEnd'
    if (
      d.use_last &&
      (subject.asset?.kind !== 'video' || d.frame === d.end - 1)
    )
      return 'needEnd'
    if (route === 'references' && !d.reference_ids.length)
      return 'needReferences'
    if (d.reference_ids.includes(d.first_id ?? subject.asset?.id ?? ''))
      return 'duplicateRef'
    if (d.mode !== 'whole' && !d.marks.some((m) => m.kind !== 'erase'))
      return 'needMarks'
    if (d.variants.some((v) => !v.prompt)) return 'needDirection'
  }
  return undefined
}
export const numberTag = (n: number) => String(n).padStart(2, '0')
export const letter = (i: number) => String.fromCharCode(65 + i)
export function money(
  currency: Shoot['scope']['cost']['currency'],
  amount?: number | null,
) {
  if (!currency || amount == null) return null
  return (
    (currency === 'CNY' ? '¥' : '$') +
    (amount / 1e6).toFixed(6).replace(/0{1,4}$/, '')
  )
}
