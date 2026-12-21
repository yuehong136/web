import isEqual from 'lodash/isEqual'
import { creative, newId } from '@/api/creative'
import type { Asset, Cut, Layer } from '@/api/creative-document'
import { getCurrentLanguage } from '@/locales/i18n'
import { appendShots, check, type Library } from './timeline'
import { newLayer } from './edit-policy'
import type { Label } from './common'

export const poseNames = ['summon', 'signal', 'return'] as const
export type Pose = (typeof poseNames)[number]
export const poseLabels = ['lanSummon', 'lanSignal', 'lanReturn'] as const
export const parts = [
  'terrace',
  'hair',
  'silk',
  'hand',
  'chest',
  'profile',
  'gaze',
  'halo',
  'astrolabe',
] as const
const node = (code: string) => (code === 'gaze' ? 'profile' : code)
const ids = [...parts, ...poseNames]
export type Kit = Map<string, Asset>
type Board = Cut['board']
export function piece(a?: Asset) {
  if (
    a?.kind === 'image' &&
    a.origin.kind === 'sample' &&
    a.origin.kit === 'lan/1'
  )
    return a.origin.piece
  return undefined
}
export function characterKit(assets: Iterable<Asset>) {
  const kit: Kit = new Map()
  for (const a of assets) {
    const id = piece(a)
    if (!id) continue
    if (kit.has(id)) return
    kit.set(id, a)
  }
  if (!ids.every((key) => kit.has(key))) return
  for (const pose of poseNames) {
    const order = parts.filter(
      (p) => p !== (pose === 'return' ? 'profile' : 'gaze'),
    )
    const template = kit.get(pose)?.origin.pose
    if (
      template?.length !== order.length ||
      template.some((p, i) => p.id !== order[i])
    )
      return
  }
  return kit
}

export function mounted(kit: Kit, pose: Pose) {
  const mounts = kit.get(pose)!.origin.pose!
  return mounts.map(({ id, ...position }) => ({
    asset_id: kit.get(id)!.id,
    ...position,
  }))
}
export function rig(board: Board, library: Library) {
  if (
    board.format !== 'wide' ||
    !board.layers.some((l) => l.asset_id && piece(library.get(l.asset_id)))
  )
    return
  const kit = characterKit(library.values())
  if (!kit) return
  const bones = new Map<string, Layer>()
  for (const l of board.layers) {
    const k = l.asset_id && piece(library.get(l.asset_id))
    if (!k || !parts.some((id) => id === k)) continue
    if (bones.has(node(k))) return
    bones.set(node(k), l)
  }
  if (bones.size !== 8) return
  const options = poseNames.map((name, index) => {
    const targets = mounted(kit, name)
    const patches = new Map<string, Layer>()
    for (const target of targets) {
      const code = piece(library.get(target.asset_id))!
      const layer = bones.get(node(code))!
      const next = { ...layer, ...target, fit: 'contain' as const }
      if (!isEqual(layer, next)) patches.set(layer.id, next)
    }
    return {
      name,
      label: poseLabels[index],
      image: kit.get(name)!,
      active: patches.size === 0,
      locked: [...patches.values()].some((l) => l.locked),
      apply: (doc: Cut) => ({
        ...doc,
        board: {
          ...doc.board,
          layers: doc.board.layers.map((l) => patches.get(l.id) ?? l),
        },
      }),
    }
  })
  return { kit, bones, options }
}

type Text = (key: Label) => string
const looks = [
  ['character', 'signal', 'lanIdentity'],
  ['prop', 'astrolabe', 'lanBeacon'],
  ['place', 'terrace', 'lanTerrace'],
] as const
const notes = ['lanSummonNote', 'lanSignalNote', 'lanReturnNote'] as const

export function characterCut(
  doc: Cut,
  kit: Kit,
  tx: Text,
  pose: Pose,
  continuity: boolean,
) {
  const items = poseNames.map((name, i) => ({
    asset: kit.get(name)!,
    title: tx(poseLabels[i]),
    note: tx(notes[i]),
  }))
  const { document } = appendShots(doc, items)
  document.board = {
    ...doc.board,
    format: 'wide',
    layers: mounted(kit, pose).map((m) =>
      newLayer('image', { ...m, fit: 'contain' }),
    ),
  }
  if (continuity) {
    const scenes = items.map(({ title, note }) => ({
      title,
      note,
      id: newId(),
    }))
    const roles = looks.map(([kind, k, note]) => {
      const asset = kit.get(k)!
      return {
        id: newId(),
        kind,
        versions: [
          {
            id: newId(),
            name: kind === 'character' ? tx('lanName') : asset.name,
            note: tx(note),
            asset_id: asset.id,
          },
        ],
      }
    })
    document.book = {
      episodes: [{ id: newId(), title: tx('lanTitle'), scenes }],
      roles,
      cameras: [],
    }
    document.clips.forEach((clip, i) => {
      clip.script = {
        scene_id: scenes[i].id,
        lines: [],
        pins: roles.map((r) => ({
          role_id: r.id,
          version_id: r.versions[0].id,
          exception: '',
        })),
      }
    })
  }
  return document
}

export async function openCharacter(
  pid: string,
  bid: string,
  tx: Text,
  pose: Pose,
  sequence: boolean,
  key: string,
) {
  const assets = await creative.character(
    pid,
    getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
    key,
  )
  const kit = characterKit(assets)
  check(kit, 'source_missing')
  const { revision: base } = await creative.open(pid, bid)
  // Retrying a lost response must never overwrite a newer edit.
  if (
    base.document.clips.length ||
    base.document.board.layers.length ||
    base.document.audio.length ||
    base.document.shots.length ||
    base.document.book
  )
    return
  const edit = {
    document: characterCut(base.document, kit, tx, pose, sequence),
    label: tx('lanTitle'),
  }
  const { proof } = await creative.preview(pid, bid, base.id, edit)
  await creative.commit(pid, bid, base.id, edit, proof, newId())
}
