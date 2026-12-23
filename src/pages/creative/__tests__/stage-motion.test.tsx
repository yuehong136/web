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
