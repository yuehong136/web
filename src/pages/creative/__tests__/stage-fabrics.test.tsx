import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import { creative } from '@/api/creative'
import { jobs } from '@/api/creative-jobs'
import { stageAPI, type StageRig } from '@/api/creative-stage'
import { emptyTake } from '@/pages/creative/stage/curves'
import { Inspector } from '@/pages/creative/stage/inspector'
import { useStage, type Stage } from '@/pages/creative/stage/use-stage'
import {
  SessionProvider,
  useSession,
  useTimeline,
} from '@/pages/creative/session'
import { alternate, caps, data, picture, space } from './studio-fixtures'

let host: HTMLDivElement, root: Root, client: QueryClient, current: Stage
let store: ReturnType<typeof useSession>['store']
const noop = () => {}
const asset = 'a'.repeat(64)
const sheets = [
  { part: 'SilkBanner', sheet: [1109, 370] as const, metal: 9, rough: 50 },
  { part: 'Cape', sheet: [500, 500] as const, metal: 0, rough: 80 },
]
function Screen() {
  const s = useStage({
    save: noop,
    back: noop,
    board: noop,
    subject: useTimeline().video[0],
  })
  const session = useSession()
  useLayoutEffect(() => {
    current = s
    store = session.store
  })
  return <Inspector s={s} />
}
async function open(cast: StageRig[] | null) {
  vi.spyOn(stageAPI, 'catalog').mockResolvedValue(
    cast
      ? {
          available: true,
          engine: 'bpy',
          build: asset,
          max_frames: 144,
          choices: [],
          cast,
        }
      : { available: false },
  )
  const snapshot = structuredClone(data)
  const c = snapshot.revision.document.clips[0]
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
  await act(async () => current.visit('pgWardrobe'))
}
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const button = (text: string, from: ParentNode = document) => {
  const found = Array.from(from.querySelectorAll('button')).find((b) =>
    (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(text),
  )
  if (!found) throw new Error('No button: ' + text)
  return found
}
const press = (text: string, from?: ParentNode) =>
  act(async () => button(text, from).click())
const surfaces = () => current.take.look.surfaces

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 30, height: 10, close() {} })),
  )
  vi.spyOn(jobs, 'list').mockResolvedValue([])
  vi.spyOn(jobs, 'planners').mockResolvedValue({ items: [], max_output: 1000 })
  vi.spyOn(creative, 'content').mockResolvedValue(new Blob(['x']))
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('picks, tunes, undoes and restores a project picture on one part', async () => {
  await open([{ rig: 'lan/1', label: 'Lan', asset, surfaces: ['SilkBanner'] }])
  await act(async () =>
    current.reportFabrics({ rig: 'lan/1', parts: [...sheets] }),
  )
  const before = current.take
  const rows = host.querySelectorAll('.pg-fabric')
  expect(Array.from(rows, (r) => r.getAttribute('aria-label'))).toEqual([
    '披帛',
    'Cape',
  ])
  expect(rows[0].textContent).toContain('3.0 : 1')
  expect(button('还原面料 · 披帛').disabled).toBe(true)
  expect(rows[0].querySelector('.pg-tuner')).toBeNull()
  await press('换图片 · 披帛')
  await press(alternate.name)
  expect(surfaces()).toEqual([{ part: 'SilkBanner', image: alternate.id }])
  // Tuning starts from the figure's own finish and is stored only once changed.
  const field = host.querySelector<HTMLInputElement>(
    '.pg-fabric input:not([type=file])',
  )!
  expect(field.value).toBe('9')
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, '40')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })
  expect(surfaces()?.[0]).toEqual({
    part: 'SilkBanner',
    image: alternate.id,
    metallic: 40,
  })
  expect({ ...current.take.look, surfaces: 0 }).toEqual({
    ...before.look,
    surfaces: 0,
  })
  expect(current.take.tracks).toEqual(before.tracks)
  await act(async () => store.getState().undo())
  expect(surfaces()).toEqual([{ part: 'SilkBanner', image: alternate.id }])
  await act(async () => store.getState().undo(true))
  expect(surfaces()?.[0].metallic).toBe(40)
  await press('还原面料 · 披帛')
  expect('surfaces' in current.take.look).toBe(false)
  expect(current.take).toEqual(before)
})

it('uploads a new picture into the project and wears it', async () => {
  await open([{ rig: 'lan/1', label: 'Lan', asset, surfaces: ['SilkBanner'] }])
  await act(async () =>
    current.reportFabrics({ rig: 'lan/1', parts: [...sheets] }),
  )
  const added = { ...picture, id: 'b'.repeat(32), name: 'Waves' }
  const upload = vi
    .spyOn(creative, 'upload')
    .mockRejectedValueOnce(new APIError(422, 'INVALID', 'invalid_media'))
    .mockResolvedValueOnce(added)
  const file = new File(['x'], 'waves.png', { type: 'image/png' })
  async function send() {
    await press('换图片 · Cape')
    const input = document.querySelector<HTMLInputElement>(
      '.cs-take-picker input[type=file]',
    )!
    Object.defineProperty(input, 'files', { value: [file] })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await settle()
  }
  await send()
  expect(surfaces()).toBeUndefined()
  expect(host.querySelector('.cs-problem')?.textContent).toContain('文件格式')
  await send()
  expect(upload).toHaveBeenLastCalledWith(space.pid, file, undefined)
  expect(surfaces()).toEqual([{ part: 'Cape', image: added.id }])
})

it('offers the figure that can be dressed and keeps the shot otherwise', async () => {
  await open([
    { rig: 'lan/1', label: 'Lan', asset },
    { rig: 'lan/2', label: 'Lan', asset: 'b'.repeat(64), surfaces: ['Cape'] },
  ])
  await act(async () => current.reportFabrics({ rig: 'lan/1', parts: [] }))
  const before = current.take
  await press('换成 lan/2')
  expect(current.take).toEqual({ ...before, rig: 'lan/2' })
  // Rows wait for the new figure instead of offering the previous one's parts.
  expect(host.querySelector('.pg-fabric')).toBeNull()
})

it('explains a figure without sheets when nothing else can be cast', async () => {
  await open([{ rig: 'lan/1', label: 'Lan', asset }])
  await act(async () => current.reportFabrics({ rig: 'lan/1', parts: [] }))
  expect(host.textContent).toContain('这个角色没有可换的面料。')
  expect(() => button('换成')).toThrow()
})

it('offers the published practice figure without a render service', async () => {
  await open(null)
  await act(async () => current.reportFabrics({ rig: 'lan/1', parts: [] }))
  await press('换成 lan/2')
  expect(current.take.rig).toBe('lan/2')
})

it('reports a picture that cannot be read and fabrics the figure cannot wear', async () => {
  vi.mocked(creative.content).mockRejectedValue(new Error('creative_missing'))
  await open([{ rig: 'lan/1', label: 'Lan', asset, surfaces: ['SilkBanner'] }])
  await act(async () =>
    current.change((t) => ({
      ...t,
      look: {
        ...t.look,
        surfaces: [
          { part: 'SilkBanner', image: picture.id },
          { part: 'Gauntlet', image: picture.id },
        ],
      },
    })),
  )
  await act(async () =>
    current.reportFabrics({ rig: 'lan/1', parts: [...sheets] }),
  )
  await settle()
  expect(host.querySelector('.pg-fabric output')?.textContent).toContain(
    '图片读取失败',
  )
  await press('清除面料')
  expect(surfaces()).toEqual([{ part: 'SilkBanner', image: picture.id }])
})
