import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import { jobs } from '@/api/creative-jobs'
import { stageAPI, type FitResult } from '@/api/creative-stage'
import { emptyTake } from '@/pages/creative/stage/curves'
import { Inspector } from '@/pages/creative/stage/inspector'
import { clipHeld, speed } from '@/pages/creative/stage/motion-takeover'
import { useStage, type Stage } from '@/pages/creative/stage/use-stage'
import { SessionProvider, useTimeline } from '@/pages/creative/session'
import { sampleBvh } from './bvh-fixture'
import { caps, data, space } from './studio-fixtures'

let host: HTMLDivElement, root: Root, client: QueryClient, current: Stage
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
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  vi.spyOn(jobs, 'list').mockResolvedValue([])
  vi.spyOn(jobs, 'planners').mockResolvedValue({ items: [], max_output: 1000 })
  vi.spyOn(stageAPI, 'catalog').mockResolvedValue({
    available: true,
    engine: 'bpy',
    build: 'a'.repeat(64),
    max_frames: 144,
    choices: [],
    cast: [{ rig: 'lan/1', label: 'Lan', asset: 'a'.repeat(64) }],
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const snapshot = structuredClone(data)
  const c = snapshot.revision.document.clips[0]
  c.frames = 120
  c.performance = emptyTake(c.frames)
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider
            caps={{ ...caps, blender: true }}
            data={snapshot}
            space={space}
          >
            <Screen />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
  await act(async () => {
    current.visit('pgMoves')
    current.anchors.open('pgMap')
  })
  const file = new File([sampleBvh()], 'private-take.bvh')
  Object.defineProperty(file, 'text', { value: async () => sampleBvh() })
  const input = host.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(input, 'files', { value: [file] })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await vi.waitFor(async () => {
    await settle()
    expect(host.querySelector('.pg-source-plot')).toBeTruthy()
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function answer(kept: FitResult['kept']) {
  const draft = {
    ...current.current,
    pickups: [
      {
        start: 40,
        end: 80,
        tracks: { liftL: [{ frame: 50, value: 60, ease: 'smooth' as const }] },
      },
    ],
  }
  const api = vi.spyOn(stageAPI, 'retarget').mockResolvedValue({
    draft,
    source_frames: 3,
    scale: 1,
    limited: [],
    ground: 'omitted',
    kept,
  })
  return { api, draft }
}
async function audition() {
  const trigger = host.querySelector('.pg-assignment')
    ?.nextElementSibling as HTMLButtonElement
  expect(trigger.disabled).toBe(false)
  await act(async () => trigger.click())
}

it('takes over only the range chosen on the timeline and leaves the steps alone', async () => {
  const before = current.current
  await act(async () => current.mark({ id: current.id, start: 40, end: 80 }))
  const { api, draft } = answer([])
  await audition()
  const request = api.mock.calls[0][1]
  expect(request).toMatchObject({
    region: 'upper',
    alignment: 'source',
    plant: false,
    window: { start: 40, end: 80 },
  })
  expect(request).not.toHaveProperty('keep')
  expect(JSON.stringify(request)).not.toMatch(/bvh|mixamorig|private-take/i)
  expect(current.take).toBe(draft)
  expect(current.frame).toBe(59)
  expect(current.current).toBe(before)
  // The source plays along the range, not along the whole shot.
  const slider = host.querySelector<HTMLInputElement>(
    '.pg-source-scope input[type=range]',
  )!
  expect([slider.min, slider.max]).toEqual(['40', '79'])
  await act(async () => {
    current.apply(draft)
  })
  expect(current.current).toEqual(draft)
})

it('drops a rehearsal when its range moves, before or after the answer', async () => {
  await act(async () => current.mark({ id: current.id, start: 40, end: 80 }))
  const { api, draft } = answer([])
  await audition()
  expect(current.audition).toBeTruthy()
  await act(async () => current.mark({ id: current.id, start: 40, end: 90 }))
  expect(current.audition).toBeNull()
  expect(current.take).toBe(current.current)
  const late = Promise.withResolvers<FitResult>()
  api.mockReturnValue(late.promise)
  await audition()
  const signal = api.mock.calls[1][2]!
  await act(async () => current.mark(null))
  expect(signal.aborted).toBe(true)
  await act(async () =>
    late.resolve({
      draft,
      source_frames: 3,
      scale: 1,
      limited: [],
      ground: 'omitted',
      kept: [],
    }),
  )
  expect(current.audition).toBeNull()
  expect(host.querySelector('.cs-problem')).toBeNull()
})

it('sends the frames to keep and shows why others were kept as well', async () => {
  await act(async () => {
    current.mark({ id: current.id, start: 40, end: 80 })
    current.seek(60)
  })
  const add = host.querySelector<HTMLButtonElement>('.pg-held button')!
  await act(async () => add.click())
  const { api } = answer([
    { start: 54, end: 66, why: 'asked' },
    { start: 66, end: 72, why: 'short' },
  ])
  await audition()
  expect(api.mock.calls[0][1].keep).toEqual([{ start: 54, end: 66 }])
  const rows = host.querySelectorAll<HTMLButtonElement>('.pg-kept button')
  expect(rows).toHaveLength(2)
  await act(async () => rows[1].click())
  expect(current.frame).toBe(66)
  expect(current.audition).toBeTruthy()
})

it('explains a refusal in the panel and brings it into view', async () => {
  await act(async () => current.mark({ id: current.id, start: 40, end: 48 }))
  const seen = vi.fn()
  HTMLElement.prototype.scrollIntoView = seen
  vi.spyOn(stageAPI, 'retarget').mockRejectedValue(
    new APIError(422, 'STUDIO_ERROR', 'takeover_empty'),
  )
  await audition()
  await vi.waitFor(async () => {
    await settle()
    expect(host.querySelector('.cs-problem')?.textContent).toContain('12')
  })
  expect(seen).toHaveBeenCalled()
  expect(current.audition).toBeNull()
  // The generic toast would only say that the input was wrong.
  const [mutation] = client.getMutationCache().getAll()
  expect(mutation.meta).toEqual({ errorFeedback: 'local' })
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
})

it('asks for a whole import exactly as before', async () => {
  const { api } = answer(undefined)
  await audition()
  expect(Object.keys(api.mock.calls[0][1]).sort()).toEqual([
    'alignment',
    'joints',
    'mirror',
    'plant',
    'region',
    'source',
  ])
  expect(api.mock.calls[0][1]).toMatchObject({ region: 'body', plant: true })
  expect(host.querySelector('.pg-held')).toBeNull()
})

it('keeps only the held frames that lie in the range', () => {
  const held = [
    { start: 0, end: 10 },
    { start: 30, end: 50 },
    { start: 90, end: 99 },
  ]
  expect(clipHeld(held, { start: 40, end: 80 })).toEqual([
    { start: 40, end: 50 },
  ])
  expect(speed(2, 25)).toBeCloseTo(2)
  expect(speed(1, 49)).toBeCloseTo(0.5)
})
