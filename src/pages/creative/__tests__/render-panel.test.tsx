import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { APIError } from '@/api/client'
import { creative, newId } from '@/api/creative'
import {
  renders,
  type RenderCatalog,
  type RenderDraft,
  type RenderJob,
  type RenderPlan,
  type RenderTool,
} from '@/api/creative-renders'
import { keyOf } from '../common'
import type { DeskStore } from '../desk'
import { newLayer } from '../edit-policy'
import { outside } from '../render-source'
import { requestedRender } from '../recent'
import { RenderPanel } from '../render-panel'
import { SessionProvider, useSession } from '../session'
import { data, caps, space, picture, alternate, rev } from './studio-fixtures'

const tile = {
  x: 31,
  y: 19,
  width: 520,
  height: 800,
  pivot: { x: 128, y: 509, angle: -35 },
}
const layers = [
  newLayer('image', { asset_id: picture.id, ...tile }),
  newLayer('image', { asset_id: picture.id, visible: false }),
  newLayer('image', { asset_id: alternate.id, opacity: 0 }),
  newLayer('text', { text: 'Private caption' }),
  newLayer('image', { asset_id: alternate.id, ...tile, x: 100 }),
]
const documentA = { ...rev.document, board: { ...rev.document.board, layers } }
const revision = { ...rev, document: documentA }
const snapshot = { ...data, history: [revision], revision }
const packageA: RenderTool = {
  pin: {
    provider: 'assets',
    skill_id: newId(),
    space_id: newId(),
    version_id: newId(),
    version: '1.0.0',
    digest: 'a'.repeat(64),
  },
  name: 'lan-registration',
  space: 'Private',
  profile: 'python',
  output: { mime: 'image/png', width: 1280, height: 720, frames: 1, fps: 0 },
}
const packageB: RenderTool = {
  ...packageA,
  pin: {
    ...packageA.pin,
    skill_id: newId(),
    version_id: newId(),
    digest: 'b'.repeat(64),
  },
  profile: 'remotion',
  name: 'lan-orrery',
  output: { mime: 'video/mp4', width: 960, height: 540, frames: 72, fps: 24 },
}
const environment: RenderCatalog['environment'] = {
  protocol: 'studio-render/1',
  image: 'sha256:' + '4'.repeat(64),
  tools: {
    lock: '1'.repeat(64),
    python: '3',
    node: '24',
    react: '19',
    pillow: '9',
    three: '1',
    remotion: '4',
    chromium: '156',
    ffmpeg: '5',
  },
}
const planOf = ({ revision, key, choice }: RenderDraft): RenderPlan => {
  const tool =
    choice.pin.version_id === packageA.pin.version_id ? packageA : packageB
  const items = [tile, { ...tile, x: 100 }]
  const i = choice.layer_id === layers[0].id ? 0 : 1
  const film = tool.profile === 'remotion'
  return {
    id: key,
    proof: '5'.repeat(64),
    expires: Math.floor(Date.now() / 1000) + 299,
    dispatches: 0,
    seconds: 150,
    retention: 3600,
    environment,
    output: tool.output,
    case: {
      ...choice,
      profile: tool.profile,
      application: 'studio',
      revision_id: revision,
      input_digest: '7'.repeat(64),
      environment: '6'.repeat(64),
    },
    input: {
      format: 'wide',
      focus: film ? 0 : i,
      layers: film ? [items[i]] : items,
      palette: choice.palette,
    },
  }
}
const ongoing: RenderJob = {
  id: newId(),
  case: {
    pin: packageA.pin,
    layer_id: layers[0].id,
    palette: 'brass',
    profile: 'python',
    application: 'studio',
    revision_id: revision.id,
    input_digest: '7'.repeat(64),
    environment: '6'.repeat(64),
  },
  output: packageA.output,
  expires: Math.floor(Date.now() / 1000) + 3000,
  status: 'running',
  failure: null,
  artifact: null,
  asset_id: null,
  events: [
    { seq: 1, at: rev.created_at, type: 'run.accepted' },
    { seq: 2, at: rev.created_at, type: 'run.queued' },
    { seq: 3, at: rev.created_at, type: 'run.started' },
  ],
}
const base: RenderCatalog = {
  online: true,
  environment,
  choices: [packageB, packageA],
  jobs: [],
}
let root: Root,
  host: HTMLDivElement,
  cache: QueryClient,
  store: DeskStore,
  dialog: ReturnType<typeof stubNativeDialog>
const buttons = (text: string) =>
  [...document.querySelectorAll('dialog button')].filter(
    (el) => (el.getAttribute('aria-label') ?? el.textContent)?.trim() === text,
  ) as HTMLButtonElement[]
const on = (text: string) => buttons(text)[0]?.disabled === false
const includes = (s: string) =>
  !!document.querySelector('dialog')?.textContent?.includes(s)
const settle = async (probe: () => boolean) =>
  vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0))
      })
      expect(probe()).toBe(true)
    },
    { interval: 10, timeout: 2300 },
  )
function Child({ version }: { version?: string }) {
  const { store: desk } = useSession()
  useLayoutEffect(() => {
    store = desk
  }, [desk])
  return (
    <RenderPanel version={version} proof={<div>Proof</div>} close={() => {}} />
  )
}
async function mount(version?: string) {
  cache.setQueryData(keyOf(space.owner, space.pid), snapshot)
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <MemoryRouter>
          <SessionProvider caps={caps} data={snapshot} space={space}>
            <Child version={version} />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}
async function refresh(next: RenderCatalog) {
  vi.mocked(renders.catalog).mockResolvedValue(next)
  await act(async () => {
    await cache.invalidateQueries({
      queryKey: ['creative', space.owner, 'render'],
    })
  })
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  dialog = stubNativeDialog()
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(renders, 'catalog').mockResolvedValue(base)
  vi.spyOn(renders, 'preview').mockImplementation(async (d) => planOf(d))
  vi.spyOn(renders, 'start').mockRejectedValue(new TypeError())
  vi.spyOn(renders, 'read').mockRejectedValue(new TypeError())
})
afterEach(async () => {
  await act(async () => root.unmount())
  dialog.restore()
  host.remove()
  cache.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('projects only visible parts and blocks a mismatched pivot and unsaved edit', async () => {
  vi.mocked(renders.preview).mockImplementationOnce(async (d) => {
    const p = planOf(d)
    p.input.layers = [
      tile,
      { ...tile, x: 100, pivot: { ...tile.pivot, angle: -15 } },
    ]
    return p
  })
  await mount()
  await settle(() => on('重新核对'))
  expect(includes('版本、输入或文件有变化')).toBe(true)
  expect(document.querySelectorAll('dialog .csr-pieces button')).toHaveLength(2)
  await act(async () => buttons('重新核对')[0].click())
  await settle(() => on('生成校对图'))
  const second = vi.mocked(renders.preview).mock.calls[1][0]
  expect(second.choice).toEqual({
    layer_id: layers.at(-1)?.id,
    pin: packageA.pin,
    palette: 'brass',
  })
  expect(JSON.stringify(second)).not.toContain('Private caption')
  await act(async () =>
    buttons('Alternate')[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    ),
  )
  await settle(
    () =>
      vi.mocked(renders.preview).mock.lastCall?.[0].choice.layer_id ===
      layers[0].id,
  )
  expect(document.activeElement).toBe(buttons('Still')[0])
  await act(async () => store.setState({ doc: { ...documentA } }))
  await settle(() => includes('未保存的更改'))
  expect(on('生成校对图')).toBe(false)
  expect(renders.start).not.toHaveBeenCalled()
})
it('reconciles an uncertain response using the approved id, without resubmission', async () => {
  await mount()
  await settle(() => on('生成校对图'))
  const b = buttons('生成校对图')[0]
  await act(async () => {
    b.click()
    b.click()
  })
  await settle(() => on('查看任务'))
  const [draft, plan] = vi.mocked(renders.start).mock.calls[0]
  expect(renders.read).toHaveBeenCalledWith(draft, plan.id)
  const job = { ...ongoing, case: plan.case, id: plan.id }
  vi.mocked(renders.read).mockResolvedValue(job)
  vi.mocked(renders.catalog).mockResolvedValue({ ...base, jobs: [job] })
  await act(async () => buttons('查看任务')[0].click())
  await settle(() => on('取消渲染'))
  expect(renders.start).toHaveBeenCalledTimes(1)
  expect(renders.read).toHaveBeenCalledTimes(2)
})
it('protects an open approval when its default version is revoked', async () => {
  await mount()
  await settle(() => on('生成校对图'))
  await refresh({ ...base, choices: [packageB] })
  await settle(() => includes('技能版本有变化'))
  expect(on('渲染 3 秒短片')).toBe(false)
  expect(renders.preview).toHaveBeenCalledTimes(1)
  await act(async () => buttons('重新核对')[0].click())
  await settle(() => on('渲染 3 秒短片'))
  expect(vi.mocked(renders.preview).mock.lastCall?.[0].choice.pin).toEqual(
    packageB.pin,
  )
  expect(renders.start).not.toHaveBeenCalled()
})
it('restores an in-flight job, stays on its result, and hides it after revocation', async () => {
  vi.mocked(renders.catalog).mockResolvedValue({ ...base, jobs: [ongoing] })
  await mount()
  await settle(() => on('取消渲染'))
  await refresh({
    ...base,
    jobs: [{ ...ongoing, status: 'interrupted', failure: 'interrupted' }],
  })
  await settle(() => includes('渲染中断'))
  expect(on('下载原件')).toBe(false)
  await refresh({ ...base, choices: [packageB] })
  await settle(() => includes('这份结果已过期'))
  expect(renders.start).not.toHaveBeenCalled()
  expect(renders.preview).not.toHaveBeenCalled()
})
it('requires reloading before a changed board can be approved and never retries the rejected start', async () => {
  vi.mocked(renders.start).mockRejectedValue(
    new APIError(412, 'STALE', 'revision_changed'),
  )
  const next = { ...revision, id: newId(), number: 2 }
  const reload = vi.spyOn(creative, 'open').mockResolvedValue({
    ...snapshot,
    revision: next,
    history: [next, revision],
  })
  await mount()
  await settle(() => on('生成校对图'))
  await act(async () => buttons('生成校对图')[0].click())
  await settle(() => on('载入最新版本'))
  expect(reload).not.toHaveBeenCalled()
  await act(async () => buttons('载入最新版本')[0].click())
  await settle(() => on('生成校对图') && includes('版本 2'))
  expect(vi.mocked(renders.preview).mock.lastCall?.[0].revision).toBe(next.id)
  expect(renders.start).toHaveBeenCalledTimes(1)
  expect(renders.read).not.toHaveBeenCalled()
})

it('locates off-frame pivots using both axes without moving points exactly on the edge', () => {
  const source = newLayer('image', {
    x: 620,
    y: 981,
    width: 372,
    height: 231,
    pivot: { x: 128, y: 509, angle: -47 },
  })
  expect(outside(source)).toMatchObject([{ label: 'xrBelow', value: 9.9 }])
  expect(outside({ ...source, x: -100, y: -120 })).toMatchObject([
    { label: 'xrToLeft', value: 5.2 },
    { label: 'xrAbove', value: 0.2 },
  ])
  expect(outside(newLayer('image', { x: 500, y: 500 }))).toEqual([])
  expect(outside(newLayer('image', { x: 501, y: 500 }))).toMatchObject([
    { label: 'xrToRight', value: 0.1 },
  ])
})

it('opens the pinned profile from a skill without starting the run', async () => {
  const version = packageB.pin.version_id
  expect(requestedRender(new URLSearchParams({ render: version }))).toBe(
    version,
  )
  for (const query of [
    'render=not-an-id',
    'render=' + version + '&render=' + version,
    'render=' + version + '&mission=' + newId(),
    'render=' + version + '&team=1',
  ])
    expect(requestedRender(new URLSearchParams(query))).toBeUndefined()
  await mount(version)
  await settle(() => on('渲染 3 秒短片'))
  expect(vi.mocked(renders.preview).mock.lastCall?.[0].choice.pin).toEqual(
    packageB.pin,
  )
  await refresh({ ...base, choices: [packageA] })
  await settle(() => on('改选其他技能'))
  expect(on('生成校对图')).toBe(false)
  expect(
    vi
      .mocked(renders.preview)
      .mock.calls.every(
        ([d]) =>
          d.choice.pin === packageB.pin || d.choice.pin.version_id === version,
      ),
  ).toBe(true)
  expect(renders.start).not.toHaveBeenCalled()
})

it('requires an explicit change if the version was removed before the board opened', async () => {
  await mount(newId())
  await settle(() => on('改选其他技能'))
  expect(renders.preview).not.toHaveBeenCalled()
  await act(async () => buttons('改选其他技能')[0].click())
  await settle(() => on('生成校对图'))
  expect(renders.start).not.toHaveBeenCalled()
})
