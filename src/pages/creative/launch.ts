import { creative, newId } from '@/api/creative'
import type { Format, StudioCapabilities, Asset } from '@/api/creative-document'
import { openCharacter, type Pose } from './character'
import type { Label } from './common'
import type { Incoming } from './use-transfer-address'
import type { View } from './desk'
import { addLayer, newLayer } from './edit-policy'
import { appendShots, placeAudio } from './timeline'
import { practice } from './windward'

export type StartMode =
  View | 'agent' | 'recipe' | 'sample' | 'character' | 'stage'
export type Start = {
  mode: StartMode
  goal: string
  pid: string
  branch?: string
  partial?: boolean
  transfer?: Incoming
}
export type Launch = {
  mode: StartMode
  title: string
  format: Format
  goal: string
  files: File[]
  names: string[]
  character?: { pose: Pose; tx: (key: Label) => string }
  motif?: { name: string; note: string }
  audio: string
  label: string
  key: string
}

export async function launch(
  request: Launch,
  caps: StudioCapabilities,
): Promise<Start> {
  const { mode, goal } = request
  const { id: pid, branch_id: branch } = await creative.create(
    request.title,
    request.format,
    request.key,
  )
  const start = { pid, branch, mode, goal }
  try {
    if (mode === 'stage') {
      const { launchStage } = await import('./stage/lan-scene')
      await launchStage(pid, branch, request.names, request.label)
    } else if (mode === 'character' && request.character) {
      await openCharacter(
        pid,
        branch,
        request.character.tx,
        request.character.pose,
        !!caps.sequence,
        request.key,
      )
    } else if (mode === 'sample')
      await practice(
        pid,
        caps,
        request.names,
        request.audio,
        request.label,
        request.motif,
      )
    else if (request.files.length) {
      let partial = false
      const assets: Asset[] = []
      for (const file of request.files) {
        try {
          assets.push(await creative.upload(pid, file))
        } catch {
          partial = true
        }
      }
      if (!assets.length) return { ...start, partial: true }
      if (mode === 'recipe' || mode === 'agent') return { ...start, partial }
      const { revision } = await creative.open(pid, branch)
      let document = revision.document
      if (mode === 'board') {
        const photos = assets.filter((asset) => asset.kind === 'image')
        if (photos.length)
          document = addLayer(
            document,
            newLayer('image', { asset_id: photos[0].id }),
          ).document
      } else {
        document = appendShots(
          document,
          assets
            .filter((asset) => asset.kind !== 'audio')
            .map((asset) => ({ asset, title: asset.name })),
          true,
        ).document
        let offset = 0
        for (const file of assets.filter((a) => a.kind === 'audio')) {
          const sound = placeAudio(document.audio, file, offset)
          document.audio.push(sound)
          offset += sound.frames
        }
      }
      if (
        document.clips.length ||
        document.audio.length ||
        document.board.layers.length
      ) {
        const edit = { document, label: request.label }
        const { proof } = await creative.preview(
          pid,
          revision.branch_id,
          revision.id,
          edit,
        )
        await creative.commit(
          pid,
          revision.branch_id,
          revision.id,
          edit,
          proof,
          newId(),
        )
      }
      return { ...start, partial }
    }
    return start
  } catch {
    // A project already exists. Never create a second one on a failed import.
    return { ...start, partial: true }
  }
}
