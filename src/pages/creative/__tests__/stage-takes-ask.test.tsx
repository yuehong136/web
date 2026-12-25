import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { t } from 'i18next'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { jobs, type Receipt } from '@/api/creative-jobs'
import { stageAPI, type StageChoice } from '@/api/creative-stage'
import type { Side } from '@/api/creative-takes'
import { skillUse } from '@/api/skill-use'
import type { MethodPreview } from '@/api/skill-use-contract'
import { SessionProvider, useTimeline } from '@/pages/creative/session'
import { emptyTake } from '@/pages/creative/stage/curves'
import { Inspector } from '@/pages/creative/stage/inspector'
import { useStage, type Stage } from '@/pages/creative/stage/use-stage'
import { useAuthStore } from '@/stores/auth'
import { caps, data, space } from './studio-fixtures'

const hash = (n: string) => n.repeat(64)
const skill = {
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
const camera = {
  ...skill,
  name: 'camera',
  pin: { ...skill.pin, skill_id: newId(), version_id: newId() },
}
const model = {
  id: newId(),
  name: 'planner-one',
  provider: 'OpenAI',
  instance: 'main',
}
const method = {
  host: 'studio',
  pin: skill.pin,
  name: 'acting',
  description: '',
  automatic: false,
  can_render: false,
  context: {
    name: 'acting',
    version: '1.0.0',
    instructions: 'Hold the pause before the lift.',
    references: [],
  },
  resources: [],
} as unknown as MethodPreview
const snapshot = structuredClone(data)
const clip = snapshot.revision.document.clips[0]
clip.frames = 120
clip.performance = emptyTake(120)
const lead = newId(),
  other = newId()
const said = 'One calm, one urgent'
// The two rows of a pair as they stand before the one answer is stored.
function waiting(state: Receipt['state'], extra: Partial<Receipt> = {}) {
  return (['A', 'B'] as Side[]).map(
    (key) =>
      ({
        id: key === 'A' ? lead : other,
        state,
        kind: 'plan',
        clip_id: clip.id,
        revision_id: snapshot.revision.id,
        created_at: '2026-12-24T09:00:00Z',
        model: model.name,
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
          base: hash('c'),
          patch: null,
        },
        group: {
          id: lead,
          key,
          label: key,
          feet: { origin: 'new', digest: hash('8') },
          answered: false,
        },
        ...extra,
      }) as unknown as Receipt,
  )
}

let host: HTMLDivElement, root: Root, client: QueryClient, current: Stage
let listed: Receipt[], models: (typeof model)[]
const noop = () => {}
function Screen() {
  const s = useStage({
    save: noop,
    back: noop,
    board: noop,
    subject: useTimeline().video[0],
  })
  useLayoutEffect(() => {
    current = s
  })
  return <Inspector s={s} />
}
const text = (key: string, values = {}) => t('creative.' + key, values)
const button = (key: string) =>
  [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(text(key)),
  )
const until = (check: () => void) =>
  vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5))
      })
      check()
    },
    { timeout: 4000 },
  )
async function click(key: string, done: () => void = noop) {
  await until(() => expect(button(key)?.disabled).toBe(false))
  await act(async () => button(key)!.click())
  await until(done)
}
async function open() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider
            caps={{ ...caps, blender: true }}
            data={structuredClone(snapshot)}
            space={space}
          >
            <Screen />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
  await until(() => expect(button('pgTakes')).toBeTruthy())
}
const box = () =>
  document.querySelector<HTMLTextAreaElement>(
    `textarea[aria-label="${text('pgTakesGoal')}"]`,
  )
async function say(goal: string) {
  await click('pgTakes', () => expect(box()).toBeTruthy())
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(box(), goal)
    box()!.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function show(items: Receipt[]) {
  listed = items
  await open()
  await act(async () => {
    current.visit('pgWork')
    current.choose(lead)
  })
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  useAuthStore.setState({
    user: { id: newId(), tenant_id: newId() },
  } as never)
  listed = []
  models = [model]
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(jobs, 'list').mockImplementation(async () => listed)
  vi.spyOn(jobs, 'planners').mockImplementation(async () => ({
    items: models,
    max_output: 2400,
  }))
  vi.spyOn(skillUse, 'preview').mockResolvedValue(method)
  vi.spyOn(stageAPI, 'catalog').mockResolvedValue({
    available: true,
    engine: 'bpy',
    build: hash('a'),
    max_frames: 144,
    locomotion: true,
    choices: [skill, camera],
    cast: [{ rig: 'lan/1', label: 'Lan', asset: hash('a') }],
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  useAuthStore.setState({ user: null } as never)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('sends one sentence once, and only after the exact terms are confirmed', async () => {
  const send = vi.spyOn(jobs, 'takes').mockImplementation(async () => {
    listed = waiting('running')
    return listed[0]
  })
  await open()
  await say('   ')
  expect(button('pgTakesAskMake')?.disabled).toBe(true)
  await act(async () => current.revise({ takes: said }))
  await click('pgTakesAskMake', () =>
    expect(document.body.textContent).toContain(text('pgTakesOnce')),
  )
  await until(() =>
    expect(document.body.textContent).toContain(
      'Hold the pause before the lift.',
    ),
  )
  expect(document.body.textContent).toContain(
    text('pgTakesCharge', { n: 2400 }),
  )
  // Every Skill the model may follow is shown, not only the first.
  expect(
    vi.mocked(skillUse.preview).mock.calls.map((c) => c[0].address.skill_id),
  ).toEqual([skill.pin.skill_id, camera.pin.skill_id])
  expect(send).not.toHaveBeenCalled()
  await click('sendOnce', () => expect(send).toHaveBeenCalledTimes(1))
  const body = send.mock.calls[0][1]
  expect(body).toMatchObject({
    clip_id: clip.id,
    revision_id: snapshot.revision.id,
    intent: 'sequence',
    feet: 'new',
    pin: skill.pin,
    alternatives: [camera.pin],
    model_id: model.id,
    goal: said,
    confirm_one_call: true,
  })
  for (const key of ['move', 'versions', 'cue'])
    expect(body).not.toHaveProperty(key)
  await until(() => expect(host.textContent).toContain(text('pgAskRuns')))
  expect(send).toHaveBeenCalledTimes(1)
})

it('sends nothing while the Skill text cannot be shown', async () => {
  const send = vi.spyOn(jobs, 'takes')
  vi.mocked(skillUse.preview).mockRejectedValue(new Error('offline'))
  await open()
  await say(said)
  await click('pgTakesAskMake', () =>
    expect(document.body.textContent).toContain(text('pgNoCall')),
  )
  expect(button('sendOnce')?.disabled).toBe(true)
  vi.mocked(skillUse.preview).mockResolvedValue(method)
  await click('pgReadAgain', () =>
    expect(button('sendOnce')?.disabled).toBe(false),
  )
  expect(send).not.toHaveBeenCalled()
})

it('falls back to given values where no planning model is registered', async () => {
  models = []
  await open()
  await click('pgTakes', () => expect(button('pgTakesMake')).toBeTruthy())
  await click('pgTakesAsk', () =>
    expect(host.textContent).toContain(text('noPlanner')),
  )
  expect(button('pgTakesAskMake')).toBeUndefined()
})

it('stops the pair as one, and only before the request is out', async () => {
  const change = vi
    .spyOn(jobs, 'change')
    .mockImplementation(async (_pid, job) => {
      listed = waiting('cancelled')
      return { ...job, state: 'cancelled' }
    })
  await show(waiting('queued'))
  await until(() => expect(host.textContent).toContain(text('pgAskWaits')))
  const stops = [...host.querySelectorAll('button')].filter(
    (b) => b.textContent === text('cancel'),
  )
  expect(stops).toHaveLength(1)
  await click('cancel', () =>
    expect(host.textContent).toContain(text('pgAskCancelled')),
  )
  expect(host.textContent).not.toContain(
    text('pgTakesUsed', { model: model.name }),
  )
  expect(change.mock.calls.map((c) => [c[1].id, c[2]])).toEqual([
    [lead, 'cancel'],
  ])
})

it('offers no way to withdraw a request that is already out', async () => {
  await show(waiting('running'))
  await until(() => expect(host.textContent).toContain(text('pgAskRuns')))
  for (const key of ['cancel', 'pgTakeResume', 'pgAskAgain'])
    expect(button(key)).toBeUndefined()
})

it('never continues a call whose result is unknown, and keeps the sentence', async () => {
  const change = vi.spyOn(jobs, 'change')
  await show(waiting('interrupted', { error: 'dispatch_unknown' }))
  await act(async () => current.revise({ takes: said }))
  await until(() => expect(host.textContent).toContain(text('pgAskNone')))
  expect(host.textContent).toContain(text('dispatch_unknown'))
  expect(button('pgTakeResume')).toBeUndefined()
  await click('pgAskAgain', () => expect(box()?.value).toBe(said))
  expect(change).not.toHaveBeenCalled()
})

const step = (start: number) => ({ start, end: 120, x: 0, z: 0, yaw: 0 })
const contacts = {
  version: 'contacts/1' as const,
  floor: { L: [step(0), step(76)], R: [step(0), step(50)], clearance: 60 },
}

it('says that kept footsteps keep their stop, and how to get another', async () => {
  const before = clip.performance
  clip.performance = { ...emptyTake(120), contacts }
  try {
    await open()
    await say(said)
    expect(host.textContent).toContain(text('pgTakesStops', { n: 77 }))
    expect(host.textContent).toContain(text('pgTakesSooner'))
  } finally {
    clip.performance = before
  }
})

it('names the frame at which an answered walk ends', async () => {
  const [A, B] = waiting('complete').map((job) => ({
    ...job,
    motion: {
      ...job.motion!,
      patch: {
        scope: 'action',
        note: 'Looks up once still',
        tracks: {},
        contacts,
      },
    },
    group: { ...job.group!, label: 'Calm', answered: undefined },
  })) as unknown as Receipt[]
  await show([A, B])
  await until(() =>
    expect(host.textContent).toContain(text('pgTakesStops', { n: 77 })),
  )
  expect(host.textContent).not.toContain(text('pgTakesSooner'))
})

it('names it for a single proposal too', async () => {
  const [{ group: _, ...job }] = waiting('complete')
  const single = {
    ...job,
    motion: {
      ...job.motion!,
      patch: {
        scope: 'action',
        note: 'Looks up once still',
        tracks: {},
        contacts,
      },
    },
  } as unknown as Receipt
  await show([single])
  await until(() =>
    expect(host.textContent).toContain(text('pgTakesStops', { n: 77 })),
  )
})

it('states the model and its one charge once for both takes', async () => {
  const [A, B] = waiting('interrupted').map((job) => ({
    ...job,
    group: {
      ...job.group!,
      label: job.group!.key === 'A' ? 'Calm' : 'Urgent',
      feet: { origin: 'new' as const, digest: hash('9') },
      answered: undefined,
    },
  }))
  await show([{ ...A, tokens: 5120, cost_usd: 0.0123 }, B])
  await until(() =>
    expect(host.textContent).toContain(
      text('pgTakesUsed', { model: model.name }),
    ),
  )
  expect(host.textContent!.split(text('usage', { n: 5120 })).length - 1).toBe(1)
  expect(
    [...host.querySelectorAll('button')].filter((b) =>
      b.textContent?.includes(text('pgTakeResume')),
    ),
  ).toHaveLength(2)
})
