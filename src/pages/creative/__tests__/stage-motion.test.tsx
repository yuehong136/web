import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { jobs } from '@/api/creative-jobs'
import { newId } from '@/api/creative'
import { stageAPI } from '@/api/creative-stage'
import { emptyTake } from '@/pages/creative/stage/curves'
import { Inspector } from '@/pages/creative/stage/inspector'
import { useStage, type Stage } from '@/pages/creative/stage/use-stage'
import { SessionProvider, useTimeline } from '@/pages/creative/session'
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
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  vi.spyOn(jobs, 'list').mockResolvedValue([])
  vi.spyOn(jobs, 'planners').mockResolvedValue({
    items: [
      { id: newId(), name: 'Director', provider: 'OpenAI', instance: 'one' },
    ],
    max_output: 1000,
  })
  vi.spyOn(stageAPI, 'catalog').mockResolvedValue({
    available: true,
    engine: 'bpy',
    build: 'a'.repeat(64),
    max_frames: 144,
    locomotion: true,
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
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(host.querySelector('.pg-direct-options')).toBeTruthy()
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('mounts director modes before a camera plan exists and selects the grounded model only on intent', async () => {
  const launch = host.querySelector<HTMLButtonElement>(
    '.pg-direct-options button',
  )
  expect(launch).toBeTruthy()
  expect(current.brief.target).toBe('pgEntire')
  await act(async () => launch!.click())
  expect(current.brief.target).toBe('pgWalkAI')
  expect(current.brief.text).toBeTruthy()
  expect(current.selected).toBeNull()
  expect(current.active).toBeNull()
})
const click = async (selector: string) => {
  const control = host.querySelector<HTMLButtonElement>(selector)
  expect(control?.disabled).toBe(false)
  await act(async () => control!.click())
}
it('keeps a movement outside the cut during comparison and applies only on request', async () => {
  const basis = current.current
  const draft = {
    ...basis,
    tracks: { liftL: [{ frame: 20, value: 29, ease: 'smooth' as const }] },
  }
  const preview = vi.spyOn(stageAPI, 'movement').mockResolvedValue(draft)
  await act(async () => current.visit('pgMoves'))
  await click('.pg-moves button')
  expect(preview).toHaveBeenCalledTimes(1)
  expect(current.take).toEqual(draft)
  expect(current.current).toBe(basis)
  expect(current.editable).toBe(false)
  await act(async () => current.pair('full'))
  expect(current.reference).toBe(basis)
  expect(current.full).toBe(true)
  await act(async () => current.visit('pgCamera'))
  expect(current.take).toBe(basis)
  expect(current.compare).toBe(false)
  await act(async () => current.visit('pgMoves'))
  await click('.pg-moves button')
  await click('.pg-rehearsal .pg-row:last-child button:last-child')
  expect(current.current).toEqual(draft)
  expect(current.audition).toBeNull()
  expect(current.editable).toBe(true)
})
it('aborts a pending rehearsal if the inspector changes and prevents a late result from being applied', async () => {
  const pending = Promise.withResolvers<typeof current.current>()
  const api = vi.spyOn(stageAPI, 'movement').mockReturnValue(pending.promise)
  await act(async () => current.visit('pgMoves'))
  await click('.pg-moves button')
  const signal = api.mock.calls[0][2]!
  expect(signal.aborted).toBe(false)
  await act(async () => current.visit('pgRig'))
  expect(signal.aborted).toBe(true)
  await act(async () => {
    pending.resolve(current.current)
    current.visit('pgMoves')
  })
  expect(current.audition).toBeNull()
})
