import { creative, newId } from '@/api/creative'
import type { Cut } from '@/api/creative-document'
import type { PerformanceTake } from '@/api/creative-performance'
import { appendShots } from '@/pages/creative/timeline'
import { emptyTake, setKeys, type Pose } from '@/pages/creative/stage/curves'

// Four placements share the same character, contact points and continuous actor time.
// Each camera remains independently editable. Frames are zero-based within a shot.
const beats: [number, Partial<Pose>][] = [
  [
    0,
    {
      turn: -57,
      look: -17,
      nod: 11,
      tilt: 0,
      bow: 4,
      twist: -8,
      openL: 13,
      bendL: 19,
      liftL: -6,
      rollL: 0,
      wristL: 0,
      gripL: 56,
      openR: 12,
      liftR: -7,
      bendR: 14,
      orb: -180,
      float: -4,
      orbX: 18,
    },
  ],
  [50, { look: -8, nod: 6, twist: -6 }],
  [84, { turn: -48, look: 18, twist: 6, bow: 2, openR: 16, gripL: 52 }],
  [96, { orbX: 16 }],
  [
    119,
    {
      turn: -22,
      look: 24,
      nod: -2,
      twist: 12,
      liftL: 0,
      openL: 15,
      bendL: 23,
      rollL: 10,
      orbX: 13,
    },
  ],
  [
    147,
    {
      turn: -6,
      look: 25,
      tilt: 3,
      nod: 5,
      openL: 26,
      liftL: 11,
      bendL: 38,
      rollL: 33,
      wristL: -13,
      orbX: 11,
      gripL: 43,
    },
  ],
  [
    180,
    {
      turn: 6,
      twist: 2,
      look: 19,
      nod: 10,
      openL: 36,
      liftL: 25,
      bendL: 65,
      rollL: 65,
      wristL: 4,
      gripL: 20,
    },
  ],
  [211, { orbX: 12 }],
  [
    215,
    {
      turn: 9,
      twist: 1,
      look: 23,
      nod: 6,
      tilt: -3,
      bow: 0,
      openL: 39,
      liftL: 36,
      bendL: 79,
      rollL: 84,
      wristL: 3,
      gripL: 8,
      openR: 13,
      bendR: 22,
    },
  ],
  [
    239,
    {
      openL: 38,
      liftL: 34,
      bendL: 78,
      wristL: 0,
      orb: -122,
      float: 1,
      orbX: 10,
    },
  ],
  [267, { orbX: 0 }],
  [
    275,
    { look: 22, nod: 1, tilt: 1, gripL: 3, bendL: 76, float: 12, orb: -41 },
  ],
  [
    320,
    { nod: -3, look: 19, liftL: 31, openL: 36, wristL: -6, orb: 79, float: 24 },
  ],
  [359, { look: 16, nod: -1, orb: 172, float: 21 }],
  [
    398,
    {
      turn: 4,
      look: 5,
      nod: 3,
      tilt: 1,
      twist: -2,
      bendL: 69,
      liftL: 25,
      orb: 258,
      float: 22,
    },
  ],
  [
    440,
    {
      turn: 2,
      look: -4,
      nod: 0,
      tilt: 0,
      bow: -1,
      bendL: 66,
      openR: 11,
      orb: 333,
      float: 24,
    },
  ],
  [479, { look: -4, nod: -1, orb: 360, float: 22 }],
]
const cameras: [Partial<Pose>, Partial<Pose>][] = [
  [
    { distance: 610, target: 95, orbit: 4, elevation: 4, lens: 48, pan: 0 },
    { distance: 490, target: 96, orbit: 2, elevation: 1, lens: 45, pan: 0 },
  ],
  [
    { distance: 514, target: 96, orbit: 2, elevation: 2, lens: 47, pan: 0 },
    { distance: 258, target: 145, orbit: 14, elevation: 1, lens: 47, pan: 15 },
  ],
  [
    { distance: 224, target: 141, orbit: 24, elevation: 2, lens: 47, pan: 23 },
    { distance: 195, target: 155, orbit: 10, elevation: 0, lens: 47, pan: 25 },
  ],
  [
    { distance: 186, target: 156, orbit: 10, elevation: 0, lens: 48, pan: 15 },
    { distance: 161, target: 164, orbit: 0, elevation: 0, lens: 54, pan: 16 },
  ],
]
export function lanSequence(): PerformanceTake[] {
  const timeline = [...beats]
  for (let f = 0; f < 480; f += 15) {
    const wind = {
      pony: Math.round(12 + 12 * Math.sin(f / 28)),
      silk: Math.round(-14 + 12 * Math.cos(f / 15)),
    }
    if (f > 0 && f % 120 === 0) timeline.push([f - 1, wind])
    timeline.push([f, wind])
  }
  return cameras.map(([from, to], index) => {
    const start = index * 120
    let take = emptyTake(120)
    for (const [f, values] of timeline.toSorted((a, b) => a[0] - b[0])) {
      if (f < start + 120) take = setKeys(take, values, Math.max(0, f - start))
    }
    take = setKeys(setKeys(take, from, 0), to, index === 3 ? 93 : 119)
    return take
  })
}

export function storyboard(doc: Cut, titles: string[]) {
  const source = lanSequence()
  const { document } = appendShots(
    doc,
    source.map((take, i) => ({ title: titles[i], frames: take.frames })),
  )
  const offset = doc.clips.length
  return {
    ...document,
    clips: document.clips.map((clip, i) =>
      i < offset ? clip : { ...clip, performance: source[i - offset] },
    ),
  }
}
export async function launchStage(
  pid: string,
  bid: string,
  names: string[],
  label: string,
) {
  const { revision } = await creative.open(pid, bid)
  if (revision.document.clips.length) return
  const edit = { label, document: storyboard(revision.document, names) }
  const { proof } = await creative.preview(pid, bid, revision.id, edit)
  await creative.commit(pid, bid, revision.id, edit, proof, newId())
}
