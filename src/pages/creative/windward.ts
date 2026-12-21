import { creative, newId } from '@/api/creative'
import type { Asset, Layer, StudioCapabilities } from '@/api/creative-document'
import wide from '@/assets/creative/windward-1.avif'
import mid from '@/assets/creative/windward-2.avif'
import sky from '@/assets/creative/windward-3.avif'
import { newLayer } from './edit-policy'
import { appendShots, placeAudio } from './timeline'

export const stills = [wide, mid, sky]
export const shotTitles = ['sailWide', 'sailMid', 'sailHigh'] as const

// A short, deterministic wave bed and three soft tones. No remote sample or audio permission.
export function tide() {
  const rate = 24000
  const samples = 9 * rate
  const data = new ArrayBuffer(44 + samples * 2)
  const v = new DataView(data)
  const text = (i: number, s: string) =>
    Array.from(s).forEach((c, n) => v.setUint8(i + n, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, data.byteLength - 8, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, samples * 2, true)
  let seed = 53,
    foam = 0
  const notes = [196, 293.665, 246.942]
  for (let i = 0; i < samples; i++) {
    const t = i / rate
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    foam = foam * 0.943 + (seed / 2147483648 - 1) * 0.057
    let y = foam * (0.24 + 0.12 * Math.cos(2.12 * t))
    for (let k = 0; k < notes.length; k++) {
      const elapsed = t - k * 2.7
      if (elapsed < 0) continue
      const a = Math.PI * 2 * elapsed * notes[k]
      y +=
        0.09 *
        Math.min(1, elapsed / 0.22) *
        Math.exp(-0.94 * elapsed) *
        (Math.sin(a) + 0.35 * Math.sin(a * 2.003))
    }
    v.setInt16(
      44 + i * 2,
      Math.round(y * 32000 * Math.min(1, t * 3, (9 - t) * 1.5)),
      true,
    )
  }
  return data
}

export async function practice(
  pid: string,
  caps: StudioCapabilities,
  names: string[],
  audioName: string,
  label: string,
  motif?: { name: string; note: string },
) {
  const media: Asset[] = []
  // Previews are for the library only. Each copy uses the packaged full-size source.
  for (const i of stills.keys()) {
    media.push(await creative.practice(pid, i, names[i] + '.jpg'))
  }
  const audio = await creative.upload(
    pid,
    new File([tide()], audioName + '.wav', { type: 'audio/wav' }),
  )
  const { revision: base } = await creative.open(pid)
  const { document } = appendShots(
    base.document,
    media.map((asset, i) => ({
      asset,
      title: names[i],
      fit: 'cover' as const,
    })),
  )
  document.audio.push(placeAudio([], audio, 0))
  if (caps.sequence && motif) {
    const scenes = names.map((title) => ({ id: newId(), title, note: '' }))
    const role_id = newId(),
      version_id = newId()
    document.book = {
      episodes: [{ id: newId(), title: label, scenes }],
      roles: [
        {
          id: role_id,
          kind: 'prop',
          versions: [{ id: version_id, ...motif, asset_id: media[0].id }],
        },
      ],
      cameras: [],
    }
    document.clips.forEach((clip, i) => {
      clip.script = {
        scene_id: scenes[i].id,
        lines: [],
        pins: [{ role_id, version_id, exception: '' }],
      }
    })
  }
  const layers: Layer[] = [
    newLayer('image', { asset_id: media[0].id }),
    newLayer('rect', { color: '#111926', opacity: 25 }),
    newLayer('rect', { color: '#fb643e', x: 75, y: 586, width: 56, height: 8 }),
  ]
  if (caps.fonts[0]) {
    const font = caps.fonts[0].key
    layers.push(
      newLayer('text', {
        font,
        text: 'WINDWARD',
        x: 75,
        y: 642,
        width: 825,
        height: 200,
        size: 93,
        color: '#fff3de',
      }),
    )
  }
  document.board.layers = layers
  const edit = { label, document }
  const proof = await creative.preview(pid, base.branch_id, base.id, edit)
  await creative.commit(
    pid,
    base.branch_id,
    base.id,
    edit,
    proof.proof,
    newId(),
  )
}
