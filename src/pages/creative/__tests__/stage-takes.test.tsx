import { createHash } from 'node:crypto'
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { t } from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { jobs, type Receipt } from '@/api/creative-jobs'
import type { PerformanceTake } from '@/api/creative-performance'
import { stageAPI, type StageChoice } from '@/api/creative-stage'
import type { GivenTakes, Side } from '@/api/creative-takes'
import {
  SessionProvider,
  useSession,
  useTimeline,
} from '@/pages/creative/session'
import { emptyTake, overlay } from '@/pages/creative/stage/curves'
import { Inspector } from '@/pages/creative/stage/inspector'
import { TakesBar } from '@/pages/creative/stage/takes-bar'
import {
  acting,
  canSample,
  contrast,
  currentMove,
  moveChoices,
  onePerPair,
  pairOf,
  styles,
} from '@/pages/creative/stage/takes'
import { useStage, type Stage } from '@/pages/creative/stage/use-stage'
import { caps, data, space } from './studio-fixtures'

const hash = (n: string) => n.repeat(64)
function digest(value: unknown) {
  const sorted = (_key: string, v: unknown): unknown =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v
  return createHash('sha256')
    .update(JSON.stringify(value, sorted))
    .digest('hex')
}
const skill: StageChoice = {
  name: 'acting',
  rigs: ['lan/1'],
  pin: {
    provider: 'assets',
    space_id: newId(),
    skill_id: newId(),
    version_id: newId(),
    version: '1.0.0',
    digest: hash('b'),
  },
} as unknown as StageChoice
const snapshot = structuredClone(data)
const clip = snapshot.revision.document.clips[0]
clip.frames = 120
const source = emptyTake(120)
clip.performance = source
const lead = newId()
const values = { A: 12, B: -9 } as const
const drafts = {} as Record<Side, PerformanceTake>
const swing = (value: number) =>
  [0, 40, 119].map((frame) => ({
    frame,
    value: frame === 40 ? value : 0,
    ease: 'smooth' as const,
  }))
function take(key: Side, extra: Partial<Receipt> = {}): Receipt {
  const patch = {
    scope: 'action' as const,
    note: 'Take ' + key,
    tracks: { nod: swing(values[key]), silk: swing(values[key] * 4) },
  }
  drafts[key] = overlay(source, patch)!
  return {
    id: key === 'A' ? lead : 'b'.repeat(32),
    state: 'complete',
    kind: 'plan',
    clip_id: clip.id,
    revision_id: snapshot.revision.id,
    created_at: '2026-12-24T09:00:00Z',
    model: null,
    items: [],
    error: null,
    sha256: null,
    bytes: null,
    tokens: null,
    cost_usd: null,
    price_source: null,
    motion: {
      scope: 'action',
      intent: 'sequence',
      base: digest(source),
      patch,
    },
    directive: { tool: 'compose_movement', approval: digest(drafts[key]) },
    group: {
      id: lead,
      key,
      label: key === 'A' ? 'Calm' : 'Urgent',
      feet: { origin: 'source', digest: hash('9') },
    },
    ...extra,
  } as unknown as Receipt
}
const kept = (key: Side) => {
  const job = take(key)
  const A = take('A')
  A.group!.choice = { job_id: job.id, approval: job.directive!.approval }
  return [A, take('B')]
}

let host: HTMLDivElement, root: Root, client: QueryClient, current: Stage
let mounted = false
let desk: ReturnType<typeof useSession>['store']
let listed: Receipt[]
const noop = () => {}
function Screen() {
  const { store } = useSession()
  const s = useStage({
    save: noop,
    back: noop,
    board: noop,
    subject: useTimeline().video[0],
  })
  useLayoutEffect(() => {
    current = s
    desk = store
    mounted = true
  })
  return (
    <>
      <Inspector s={s} />
      <TakesBar s={s} />
    </>
  )
}
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
// The fixed part of a label, without the name of a take.
const words = (key: string) =>
  t('creative.' + key, { name: '|', side: '|', n: '|' }).split('|')
const button = (key: string) =>
  [...host.querySelectorAll('button')].find((b) =>
    words(key).every((part) => b.textContent?.includes(part)),
  )
const until = (check: () => void) =>
  vi.waitFor(
    async () => {
      await settle()
      check()
    },
    { timeout: 4000 },
  )
// A take is checked against its digest first, so its effect is waited for.
async function click(text: string, done: () => void = noop) {
  await until(() => expect(button(text)?.disabled).toBe(false))
  await act(async () => button(text)!.click())
  await until(done)
}
// Open a menu by its label and take the option that starts with this text.
async function choose(label: string, text: string) {
  const menu = host.querySelector<HTMLElement>(`[aria-label="${label}"]`)
  expect(menu).toBeTruthy()
  const key = (name: string) =>
    new KeyboardEvent('keydown', { key: name, bubbles: true })
  await act(async () => {
    menu!.focus()
    menu!.dispatchEvent(key('ArrowDown'))
  })
  // The list opens at the current option, and the arrow keys move on from it.
  const list = document.getElementById(menu!.getAttribute('aria-controls')!)!
  const options = [...list.querySelectorAll<HTMLElement>('[role=option]')]
  const from = options.findIndex(
    (o) => o.getAttribute('aria-selected') === 'true',
  )
  const to = options.findIndex((o) => o.textContent?.includes(text))
  expect(to).toBeGreaterThanOrEqual(0)
  for (let i = from; i !== to; i += Math.sign(to - from))
    await act(async () => {
      document.activeElement!.dispatchEvent(
        key(to > from ? 'ArrowDown' : 'ArrowUp'),
      )
    })
  await act(async () => {
    options[to].dispatchEvent(key('Enter'))
  })
  await settle()
}
const press = (key: string) =>
  act(async () => {
    host.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })
async function open(items: Receipt[], performance = source) {
  listed = items
  const shown = structuredClone(snapshot)
  shown.revision.document.clips[0].performance = performance
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider
            caps={{ ...caps, blender: true }}
            data={shown}
            space={space}
          >
            <Screen />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
  await until(() => expect(mounted && current.source).toBeTruthy())
}
async function record(items: Receipt[]) {
  await open(items)
  await act(async () => {
    current.visit('pgWork')
    current.choose(lead)
  })
  await settle()
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  mounted = false
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(jobs, 'list').mockImplementation(async () => listed)
  vi.spyOn(jobs, 'planners').mockResolvedValue({ items: [], max_output: 1000 })
  vi.spyOn(stageAPI, 'catalog').mockResolvedValue({
    available: true,
    engine: 'bpy',
    build: hash('a'),
    max_frames: 144,
    locomotion: true,
    choices: [skill],
    cast: [{ rig: 'lan/1', label: 'Lan', asset: hash('a') }],
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('keeps every beat away from the cut and out of locked lanes', () => {
  for (const frames of [36, 120, 144])
    for (const style of ['calm', 'urgent'] as const) {
      const text = { label: style, note: style }
      const { accents, strength } = acting(emptyTake(frames), style, text)
      expect(strength).toBe(styles[style].strength)
      expect(accents.length).toBeGreaterThan(0)
      for (const a of accents) {
        expect(a.frame).toBeGreaterThanOrEqual(5)
        expect(a.frame).toBeLessThanOrEqual(frames - 6)
      }
      const locked = { ...emptyTake(frames), pins: ['nod' as const] }
      expect(
        acting(locked, style, text).accents.some((a) => a.control === 'nod'),
      ).toBe(false)
    }
  const choices = moveChoices(source)
  expect(choices).toContain(currentMove(source, choices))
})

it('shows a pair once and puts the body before hair and sash', () => {
  const other = { ...take('A'), id: newId(), group: undefined }
  const all = [take('B'), other, take('A')]
  expect(onePerPair(all)).toEqual([all[0], other])
  const busy = all.map((job) => ({
    ...job,
    state: job.group?.key === 'A' ? ('running' as const) : ('queued' as const),
  }))
  expect(onePerPair(busy)[0]).toMatchObject({ id: lead, state: 'running' })
  expect(pairOf(all, lead).jobs.B).toBe(all[0])
  expect(pairOf(all, lead).chosen).toBeUndefined()
  expect(pairOf(kept('B'), lead).chosen?.group?.key).toBe('B')
  expect(contrast(drafts.A, drafts.B).map((r) => r.lane)).toEqual([
    'nod',
    'silk',
  ])
  expect(contrast(drafts.A, drafts.A)).toEqual([])
})

it('sends both takes with the footsteps of the shot and without a model', async () => {
  const send = vi.spyOn(jobs, 'takes').mockImplementation(async () => {
    listed = [take('A'), take('B')]
    return listed[0]
  })
  await open([])
  await click('pgTakes')
  await click('pgTakesMake')
  expect(send).toHaveBeenCalledTimes(1)
  const body = send.mock.calls[0][1] as GivenTakes
  expect(body).toMatchObject({
    clip_id: clip.id,
    revision_id: snapshot.revision.id,
    intent: 'sequence',
    feet: 'new',
    pin: skill.pin,
  })
  expect(body.versions.map((v) => v.strength)).toEqual([72, 116])
  expect(body.source).toEqual(current.current)
  await until(() => expect(button('pgTakesEnter')).toBeTruthy())
  expect(current.deck).toBe(lead)
})

it('offers a real walk only where the walking model can run', () => {
  expect(canSample(source, 'walk', true)).toBe(true)
  expect(canSample(source, 'walk', false)).toBe(false)
  expect(canSample(source, 'walk', undefined)).toBe(false)
  expect(canSample(source, 'bow', true)).toBe(false)
  expect(canSample(source, undefined, true)).toBe(false)
  for (const frames of [48, 145])
    expect(canSample(emptyTake(frames), 'walk', true)).toBe(false)
  const locked = { ...source, pins: ['kneeL' as const] }
  expect(canSample(locked, 'walk', true)).toBe(false)
})

it('does not count leg curves that the footsteps replace', () => {
  const row = { start: 0, end: 120, x: 160, z: 34, yaw: 0 }
  const contacts = {
    version: 'contacts/1' as const,
    floor: { L: [row], R: [{ ...row, x: -160 }], clearance: 60 },
  }
  const [a, b] = ([4, 40] as const).map((value) => ({
    ...source,
    contacts,
    tracks: { kneeL: swing(value), nod: swing(value / 4) },
  }))
  expect(contrast(a, b).map((r) => r.lane)).toEqual(['nod'])
  const loose = [a, b].map((t) => ({ ...t, contacts: undefined }))
  expect(contrast(loose[0], loose[1]).map((r) => r.lane)).toEqual([
    'kneeL',
    'nod',
  ])
})

it('asks for two samples on new footsteps when a real walk is picked', async () => {
  const send = vi.spyOn(jobs, 'takes').mockImplementation(async () => {
    listed = [take('A'), take('B')]
    return listed[0]
  })
  await open([])
  await click('pgTakes')
  await choose(words('pgTakeSource')[0], words('pgTakeKimodo')[0])
  await until(() =>
    expect(host.textContent).toContain(words('pgTakesFreeWalk')[0]),
  )
  await click('pgTakesMake', () => expect(send).toHaveBeenCalledTimes(1))
  expect(send.mock.calls[0][1]).toMatchObject({
    intent: 'locomotion',
    feet: 'new',
  })
})

it('lets both takes stop early and look at the prop at their own moment', async () => {
  const send = vi.spyOn(jobs, 'takes').mockImplementation(async () => {
    listed = [take('A'), take('B')]
    return listed[0]
  })
  await open([], { ...source, prop: 'left' })
  await click('pgTakes')
  const eyes = (side: Side) => words('pgGazeWhen')[0] + ' · ' + side
  await choose(words('pgStopWalk')[0], words('pgStopSet')[0])
  await choose(eyes('A'), words('pgGazeLate')[0])
  await choose(eyes('B'), words('pgGazeEarly')[0])
  await click('pgTakesMake', () => expect(send).toHaveBeenCalledTimes(1))
  const { move, versions } = send.mock.calls[0][1] as GivenTakes
  expect(move).toMatchObject({ action: 'approach', arrive: 77 })
  expect(versions.map((v) => v.gaze)).toEqual(['late', 'early'])
  for (const v of versions)
    expect(v.accents.some((a) => a.frame > 82)).toBe(true)
})

it('says which sample is running, which waits, and that one can continue', async () => {
  const walk = (key: Side, extra: Partial<Receipt>) => {
    const job = take(key, extra)
    return {
      ...job,
      motion: { ...job.motion!, intent: 'locomotion' as const, patch: null },
      directive: undefined,
    } as Receipt
  }
  await record([
    walk('A', { state: 'running', motion_phase: 'sampling' }),
    walk('B', { state: 'queued', motion_phase: 'waiting' }),
  ])
  const text = () =>
    [...host.querySelectorAll('.pg-take')].map((e) => e.textContent)
  expect(text()[0]).toContain(words('pgSampling')[0])
  expect(text()[1]).toContain(words('pgTakeQueued')[0])
  expect(button('pgTakeResume')).toBeUndefined()
  await act(async () => {
    listed = [
      walk('A', { state: 'cancelled' }),
      walk('B', {
        state: 'interrupted',
        motion_phase: 'sampling',
        error: 'locomotion_interrupted',
      }),
    ]
    await client.invalidateQueries()
  })
  await until(() => expect(button('pgTakeResume')).toBeTruthy())
  expect(text()[1]).toContain(words('pgTakePausedWalk')[0])
  expect(text()[1]).not.toContain(words('pgSampling')[0])
})

it('compares on one clock, never picks by itself and leaves the cut alone', async () => {
  await record([take('A'), take('B')])
  const before = current.current
  expect(button('pgTakeAdopt')).toBeUndefined()
  await click('pgTakesEnter', () => expect(current.duo?.view).toBe('both'))
  expect([current.reference, current.take]).toEqual([drafts.A, drafts.B])
  expect(current.frame).toBe(40)
  expect(current.lane).toBe('nod')
  await press('1')
  expect(current.take).toEqual(drafts.A)
  await press('2')
  expect(current.take).toEqual(drafts.B)
  await press('0')
  expect(current.take).toBe(before)
  await press('c')
  expect(current.reference).toEqual(drafts.A)
  expect(current.frame).toBe(40)
  expect(current.current).toBe(before)
  expect(current.editable).toBe(false)
  expect(
    host.querySelectorAll('.pg-takes-bar [aria-pressed=true]').length,
  ).toBe(1)
  await press('Escape')
  expect(current.duo).toBeNull()
  expect(host.querySelector('.pg-takes-bar')).toBeNull()
})

it('applies only the kept take, undoes it, and lets the other replace it unsaved', async () => {
  const choose = vi
    .spyOn(jobs, 'choose')
    .mockImplementation(async (_pid, job) => {
      listed = kept(job.group!.key)
      return listed[0]
    })
  await record([take('A'), take('B')])
  const before = current.current
  await click('pgTakeKeep')
  expect(choose.mock.calls[0].slice(1)).toEqual([
    expect.objectContaining({ id: lead }),
    null,
  ])
  expect(current.current).toBe(before)
  await click('pgTakeAdopt', () => expect(current.current).toEqual(drafts.A))
  await until(() => expect(host.querySelector('.pg-flag')).toBeTruthy())
  expect(button('pgTakeAdopt')).toBeUndefined()
  await click('pgTakeSwitch')
  expect(choose.mock.calls[1][2]).toBe(lead)
  expect(current.current).toEqual(drafts.A)
  await click('pgTakeAdopt', () => expect(current.current).toEqual(drafts.B))
  await act(async () => desk.getState().undo())
  await act(async () => desk.getState().undo())
  expect(current.current).toEqual(before)
})

it('continues one interrupted take while the finished one can be watched', async () => {
  const change = vi
    .spyOn(jobs, 'change')
    .mockImplementation(async (_p, job) => ({
      ...job,
      state: 'queued',
    }))
  await record([take('A'), take('B', { state: 'interrupted' })])
  await click('pgTakesEnterOne', () => expect(current.duo?.view).toBe('A'))
  expect(
    [...host.querySelectorAll<HTMLButtonElement>('.pg-takes-bar button')].map(
      (b) => b.disabled,
    ),
  ).toEqual([false, false, true, true, false])
  await press('2')
  expect(current.duo?.view).toBe('A')
  await click('pgTakeResume')
  expect(change.mock.calls[0].slice(1)).toEqual([
    expect.objectContaining({ id: 'b'.repeat(32) }),
    'resume',
  ])
})

it('keeps a pair of an older version readable but closed', async () => {
  await record([
    take('A', { revision_id: newId() }),
    take('B', { revision_id: newId() }),
  ])
  expect(host.textContent).toContain(words('pgTakesClosed')[0])
  for (const text of ['pgTakesEnter', 'pgTakeKeep', 'pgTakeAdopt'])
    expect(button(text)).toBeUndefined()
})
