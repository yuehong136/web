import { pending, type Receipt } from '@/api/creative-jobs'
import {
  isAnswered,
  sides,
  type Acting,
  type Footing,
  type GivenTakes,
  type Side,
} from '@/api/creative-takes'
import {
  action,
  type Channel,
  type PerformanceTake,
} from '@/api/creative-performance'
import { at, bound } from '@/pages/creative/stage/curves'
import { cueChoices, cueFor } from '@/pages/creative/stage/director-cue'
import {
  arrival,
  available,
  defaultScore,
  fitStop,
  landed,
  LOOK,
  support,
  walks,
} from '@/pages/creative/stage/motion-ops'
import { writable } from '@/pages/creative/stage/axes'

export type Move = GivenTakes['move']
export type Pair = {
  id: string
  lead?: Receipt
  jobs: Partial<Record<Side, Receipt>>
  chosen?: Receipt
}

export function pairOf(jobs: Receipt[] | undefined, id: string): Pair {
  const pair: Pair = { id, jobs: {} }
  for (const job of jobs ?? []) {
    if (job.group?.id !== id) continue
    pair.jobs[job.group.key] = job
    if (job.id === id) pair.lead = job
  }
  const kept = pair.lead?.group?.choice?.job_id
  pair.chosen = sides.map((k) => pair.jobs[k]).find((j) => j && j.id === kept)
  return pair
}

// Until the model has answered, both takes are one piece of work.
export const answered = (pair: Pair) =>
  sides.some((k) => pair.jobs[k] && isAnswered(pair.jobs[k].group!))
export function takeTitle(job: Receipt) {
  const group = job.group!
  return isAnswered(group) ? group.key + ' · ' + group.label : group.key
}

// The task list shows a pair once, where its newest receipt is. A take that is
// at work speaks for a partner that only waits its turn.
export function onePerPair(jobs: Receipt[]) {
  const seen = new Set<string>()
  return jobs.flatMap((job) => {
    if (!job.group) return [job]
    if (seen.has(job.group.id)) return []
    seen.add(job.group.id)
    const pair = jobs.filter((j) => j.group?.id === job.group!.id)
    return [
      pair.find((j) => j.state === 'running') ?? pair.find(pending) ?? job,
    ]
  })
}

// [control, share of the shot, how far to lean from the shared movement]. The
// engine fits each beat between the keys of that movement and never moves the
// first or last pose, so the cut stays where the director left it. When the walk
// stops early these beats belong to the walk, and `standing` fills the rest.
type Beat = [Channel, number, number]
type Style = { strength: number; accents: Beat[]; standing: Beat[] }
export const styles = {
  calm: {
    strength: 72,
    accents: [
      ['nod', 0.3, 8],
      ['bow', 0.3, 2],
      ['nod', 0.62, 6],
    ],
    standing: [['bow', 0.5, 3]],
  },
  urgent: {
    strength: 116,
    accents: [
      ['bow', 0.24, 10],
      ['nod', 0.24, -9],
      ['twist', 0.4, 8],
      ['silk', 0.32, 30],
      ['pony', 0.32, 20],
      ['bow', 0.58, 5],
    ],
    standing: [
      ['silk', 0.25, 14],
      ['bow', 0.4, 7],
    ],
  },
} satisfies Record<string, Style>
export type StyleName = keyof typeof styles

export function acting(
  source: PerformanceTake,
  style: StyleName,
  text: Pick<Acting, 'label' | 'note'>,
  strength: number = styles[style].strength,
  stop?: number,
): Acting {
  const free = writable(source, action, null)
  const last = source.frames - 1
  const { accents, standing }: Style = styles[style]
  const place = (beats: Beat[], from: number, to: number) =>
    beats
      .filter(([control]) => free.includes(control))
      .map(([control, share, by]) => ({
        control,
        frame: from + Math.round((to - from) * share),
        by,
      }))
  const home = stop ?? last
  // A beat swells and fades, and the last frames stay as they are.
  const room = last - home >= LOOK + 5
  return {
    ...text,
    strength,
    accents: [
      ...place(accents, 0, home),
      ...(room ? place(standing, home, last) : []),
    ],
  }
}

export function moveChoices(source: PerformanceTake): Move['action'][] {
  const free = writable(source, action, null)
  if (!available(source, 'sequence', null, free)) return []
  return cueChoices(source, 'sequence', free)
}

// The walking model needs its own runtime, a whole walk and free legs.
export function sampleChoices(
  source: PerformanceTake,
  installed: boolean | undefined,
): Move['action'][] {
  const free = writable(source, action, null)
  if (!installed || !available(source, 'locomotion', null, free)) return []
  return cueChoices(source, 'locomotion', free)
}
export const canSample = (
  source: PerformanceTake,
  move: Move['action'] | undefined,
  installed: boolean | undefined,
) => !!move && sampleChoices(source, installed).includes(move)

// Start from what the shot already does. A walk is recognised by its footsteps.
export function currentMove(
  source: PerformanceTake,
  choices: Move['action'][],
): Move['action'] | undefined {
  const c = source.contacts
  const held = c?.grasp && c.grasp.start !== c.grasp.end
  const steps = (c?.floor?.L.length ?? 0) + (c?.floor?.R.length ?? 0) > 2
  const guess = steps
    ? held
      ? 'cross'
      : source.prop === 'left' || source.prop === 'right'
        ? 'approach'
        : 'walk'
    : held
      ? 'collect'
      : undefined
  return guess && choices.includes(guess) ? guess : choices[0]
}

// Kept footsteps bring their own stop. The walking model needs another ninth of
// its walk to come to rest after the last step.
function rested(source: PerformanceTake, sampled: boolean) {
  const down = landed(source.contacts?.floor)
  return down && sampled ? Math.ceil(down / 0.86) : down
}
export function moveFor(
  source: PerformanceTake,
  action: Move['action'],
  base: Omit<Move, 'action' | 'touch'>,
  steps: Footing = 'new',
  sampled = false,
): Move {
  const { arrive: wanted, ...rest } = base
  const own = steps === 'source' && walks(action)
  const arrive = own
    ? rested(source, sampled)
    : fitStop(source, { ...base, action }, wanted, sampled)
  const move = {
    ...rest,
    action,
    ...(own || arrive === undefined ? {} : { arrive }),
  }
  const cue = cueFor(action, source.frames, arrive)
  if (!('touch' in cue)) return move
  const now = source.contacts?.grasp
  const kept = now && now.start !== now.end && !source.contacts?.clock
  const first = action === 'cross' ? arrival(source.frames, action, arrive) : 0
  return {
    ...move,
    touch: kept ? bound(now.touch, first + 2, source.frames - 9) : cue.touch,
  }
}

// The frame at which both takes stand, or nothing when they walk to the end of
// the shot or go on to reach for the prop.
export function standsAt(
  source: PerformanceTake,
  move: Move,
  steps: Footing,
  sampled: boolean,
) {
  if (move.action !== 'approach' && move.action !== 'walk') return undefined
  const home = steps === 'source' ? rested(source, sampled) : move.arrive
  return home !== undefined && home < source.frames - 1 ? home : undefined
}
export const gazes = ['early', 'stop', 'late'] as const
export type Gaze = (typeof gazes)[number]
export const gazeChoices = (frames: number, home: number | undefined) =>
  gazes.filter(
    (k) => k !== 'late' || (home !== undefined && home + LOOK < frames),
  )
export const plainMove = (): Omit<Move, 'action' | 'touch'> => {
  const { travel_cm, beat, lead, facing } = defaultScore('approach')
  return { travel_cm, beat, lead, facing }
}

export function footing(source: PerformanceTake): Footing {
  return source.contacts?.floor ? 'source' : 'new'
}

const trailing: readonly Channel[] = ['silk', 'pony']
// Footsteps place the legs, so these curves are not what the picture shows.
const legs = support.filter((k) => /^(stride|knee|heel|stance)/.test(k))

// The measured difference between two finished takes. No threshold decides
// whether they differ enough. The director reads the number. The body comes
// first, because hair and sash only follow it.
export function contrast(a: PerformanceTake, b: PerformanceTake, limit = 4) {
  const placed = !!a.contacts?.floor && !!b.contacts?.floor
  return action
    .filter((lane) => !placed || !legs.includes(lane))
    .map((lane) => {
      let frame = 0,
        most = 0
      for (let f = 0; f < a.frames; f++) {
        const gap = Math.abs(at(a, lane, f) - at(b, lane, f))
        if (gap > most) {
          most = gap
          frame = f
        }
      }
      return { lane, frame, most }
    })
    .filter((row) => row.most >= 0.5)
    .sort(
      (x, y) =>
        Number(trailing.includes(x.lane)) - Number(trailing.includes(y.lane)) ||
        y.most - x.most,
    )
    .slice(0, limit)
}
