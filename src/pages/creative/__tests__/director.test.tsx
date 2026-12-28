import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { creative, newId } from '@/api/creative'
import { jobs } from '@/api/creative-jobs'
import { director } from '@/api/creative-director'
import * as activity from '@/api/creative-activity'
import { shoots } from '@/api/creative-shoots'
import {
  type Mission,
  type PlanOffer,
  type MissionDetail,
} from '@/api/creative-missions'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { keyOf } from '../common'
import { Workspace } from '../workspace'
import { SessionProvider } from '../session'
import { FrameReview } from '../frame-review'
import {
  differs,
  preferredVariant,
  restoreLocal,
  decorate,
} from '../director-model'
import { subjects } from '../direction'
import { caps, data, space, rev, library } from './studio-fixtures'

const model = {
  id: newId(),
  provider: 'OpenAI',
  name: 'Planner',
  instance: 'Studio',
}
const [a, b] = rev.document.clips.map((c) => c.id)
const settings = { reverse: false, mirror: false, strength: 85 }
const beat = {
  target_id: a,
  source: 'push',
  controls: settings,
  value: '',
  reason: 'Closer',
}
const budget = {
  calls: 1,
  usd_micros: 1090,
  cny_micros: 0,
  unpriced: 0,
  metered: true,
  unknown: false,
  previous: false,
}
const ongoing: Mission = {
  id: newId(),
  revision_id: rev.id,
  parent_id: null,
  kind: 'plan',
  state: 'ready',
  epoch: 0,
  model,
  created_at: rev.created_at,
  updated_at: rev.created_at,
  error: null,
  sent: true,
  title: '',
  usage: { tokens: 42, cost_usd: 0.0001, price_source: 'litellm' },
  budget,
  scope: {
    revision_id: rev.id,
    targets: [a, b],
    references: [],
    language: 'zh',
    fields: ['frames'],
    previous_id: null,
    image_id: null,
    video_id: null,
    skills: [],
  },
  options: [
    {
      id: 'push',
      tool: 'camera/1',
      number: 1,
      title: null,
      series_id: null,
      targets: [a, b],
      recipe: {
        tool: 'camera/1',
        points: [
          { at: 0, x: 500, y: 500, zoom: 100 },
          { at: 10000, x: 500, y: 500, zoom: 140 },
        ],
      },
    },
  ],
  proposal: {
    title: 'Tide',
    overview: 'Two beats',
    attention: [],
    beats: [beat, { ...beat, target_id: b, source: null }],
  },
  steps: [],
  draft: null,
  remaining: null,
}
const quote: PlanOffer = {
  proof: 'a'.repeat(64),
  budget,
  model,
  expires: Math.ceil(Date.now() / 1000) + 900,
  cost: {
    basis: 'estimate',
    currency: 'USD',
    amount_micros: 1090,
    source: 'litellm',
    calls: 1,
  },
  stills: ['/9j/AAAA', '/9j/BBBB'],
  context: {
    fps: 24,
    language: 'zh',
    options: [],
    slots: ['A', 'B'].map((name, i) => ({
      slot: i + 1,
      editable: true,
      kind: 'clip',
      format: 'wide',
      options: [1],
      name,
      frames: 72,
      image: i + 1,
      sampled_frame: 35,
    })),
  },
}
let host: HTMLDivElement,
  root: Root,
  cache: QueryClient,
  router: ReturnType<typeof createMemoryRouter> | undefined,
  dialog: ReturnType<typeof stubNativeDialog>
const methods = ['scrollTo', 'scrollIntoView'].map(
  (k) =>
    [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)] as const,
)
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
  for (const [k] of methods)
    Object.defineProperty(HTMLElement.prototype, k, {
      value: vi.fn(),
      configurable: true,
    })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  dialog = stubNativeDialog()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  cache.setQueryData(keyOf(space.owner, space.pid), data)
  vi.spyOn(creative, 'content').mockResolvedValue(new Blob())
  vi.spyOn(shoots, 'recent').mockResolvedValue({ items: [], assets: [] })
  vi.spyOn(jobs, 'list').mockResolvedValue([])
  vi.spyOn(director, 'models').mockResolvedValue([
    { ...model, vision: true, routes: ['ideas'] },
  ])
  vi.spyOn(director, 'history').mockResolvedValue({ next: null, items: [] })
  vi.spyOn(director, 'quote').mockResolvedValue(quote)
  vi.spyOn(director, 'plan').mockResolvedValue(ongoing)
  vi.spyOn(director, 'detail').mockResolvedValue({
    mission: ongoing,
    assets: [],
    shoots: [],
  })
  vi.spyOn(director, 'batch').mockRejectedValue(new Error('unexpected batch'))
  vi.spyOn(director, 'preflight').mockRejectedValue(
    new Error('unexpected preflight'),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  router?.dispose()
  router = undefined
  host.remove()
  cache.clear()
  dialog.restore()
  for (const [k, prior] of methods) {
    if (prior) Object.defineProperty(HTMLElement.prototype, k, prior)
    else Reflect.deleteProperty(HTMLElement.prototype, k)
  }
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
function find(name: string) {
  return [...host.querySelectorAll('button')].find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name,
  )
}
async function click(name: string) {
  const btn = find(name)
  expect(btn?.disabled, name).toBe(false)
  await act(async () => btn!.click())
}
async function settle(ready: () => boolean) {
  const until = Date.now() + 3500
  while (!ready() && Date.now() < until)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 12))
    })
  expect(ready()).toBe(true)
}
async function key(target: HTMLElement, name: string) {
  await act(async () => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
      }),
    )
  })
}
const baseLink = '/?branch=' + rev.branch_id + '&keep=1'
async function mount(enabled = true, initialMission?: string) {
  await import('../director-workspace')
  const element = (
    <SessionProvider
      space={space}
      data={data}
      caps={{ ...caps, shoots: true, skills: true, director: enabled }}
    >
      <Workspace initialMission={initialMission} />
    </SessionProvider>
  )
  router = createMemoryRouter([{ path: '/', element }], {
    initialEntries: [
      baseLink +
        (initialMission ? '&mission=' + initialMission : '') +
        '#anchor',
    ],
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <RouterProvider router={router!} />
      </QueryClientProvider>,
    ),
  )
  if (initialMission) return
  await key(document.body, 'a')
  if (enabled) await settle(() => !!find('镜头中帧'))
}
async function enter() {
  await click('由远及近')
  await click('镜头中帧')
  await click('预览发送内容')
  await settle(() => !!find('发送并规划'))
}
async function accept() {
  const checkbox = host.querySelector<HTMLElement>(
    '.da-footer [role=checkbox]',
  )!
  await act(async () => checkbox.click())
  await click('发送并规划')
  await settle(() => !!find('补充要求'))
}
it('restores a linked proposal without resubmitting and removes only its receipt on exit', async () => {
  await mount(true, ongoing.id)
  await settle(() => !!find('补充要求'))
  expect(router!.state.location.search).toBe(
    baseLink.slice(1) + '&mission=' + ongoing.id,
  )
  await click('返回工作台')
  await settle(() => router!.state.location.search === baseLink.slice(1))
  expect(router!.state.location.hash).toBe('#anchor')
  await key(document.body, 'a')
  await settle(() =>
    router!.state.location.search.endsWith('mission=' + ongoing.id),
  )
  expect(director.plan).not.toHaveBeenCalled()
  expect(director.batch).not.toHaveBeenCalled()
})

it('reads milestones only on demand and never submits work when reading a receipt', async () => {
  vi.mocked(director.detail).mockResolvedValue({
    mission: { ...ongoing, event_seq: 2 },
    assets: [],
    shoots: [],
  })
  const request = vi.spyOn(activity, 'missionActivity').mockResolvedValue({
    branch_id: rev.branch_id,
    mission_id: ongoing.id,
    revision_id: rev.id,
    cursor: 2,
    truncated: false,
    events: [
      {
        seq: 1,
        state: 'sending',
        action: null,
        at: rev.created_at,
        completed: 0,
        pending: 0,
        target_id: null,
      },
      {
        seq: 2,
        state: 'ready',
        action: null,
        at: rev.created_at,
        completed: 0,
        pending: 0,
        target_id: null,
      },
    ],
  })
  await mount(true, ongoing.id)
  await settle(() => !!find('补充要求'))
  const control = [...host.querySelectorAll('summary')].find(
    (s) => s.textContent === '执行记录 · 2',
  )
  expect(control).toBeDefined()
  expect(request).not.toHaveBeenCalled()
  await act(async () => control!.click())
  await settle(() => !!host.querySelector('.da-trail'))
  expect(
    [...host.querySelectorAll('.da-trail li span')].map((n) => n.textContent),
  ).toEqual(['提案就绪', '开始请求规划模型'])
  expect(request).toHaveBeenCalledOnce()
  expect(request.mock.calls[0]?.slice(0, 2)).toEqual([space.pid, rev.branch_id])
  expect(director.plan).not.toHaveBeenCalled()
  expect(director.batch).not.toHaveBeenCalled()
})

it('gates the dedicated shortcut and never reads a disabled planner catalog', async () => {
  await mount(false)
  expect(find('项目 Agent')).toBeUndefined()
  expect(director.models).not.toHaveBeenCalled()
})
it('keeps raw samples out of the project cache, requires a fresh decision and only starts planning', async () => {
  await mount()
  const textarea = host.querySelector('textarea')!
  await key(textarea, 'a')
  expect(find('镜头中帧')?.getAttribute('aria-pressed')).toBe('false')
  await enter()
  expect(find('发送并规划')!.disabled).toBe(true)
  expect(director.plan).not.toHaveBeenCalled()
  expect(vi.mocked(director.quote).mock.calls[0][1].scope.fields).toEqual([
    'frames',
  ])
  const sample = () => host.querySelector<HTMLImageElement>('img.da-sample')
  expect(sample()?.getAttribute('src')).toBe(
    'data:image/jpeg;base64,' + quote.stills[0],
  )
  await click('下一个画面')
  expect(sample()?.getAttribute('src')).toBe(
    'data:image/jpeg;base64,' + quote.stills[1],
  )
  expect(host.textContent).toContain('2 / 2')
  expect(JSON.stringify(cache.getQueriesData({}))).not.toContain(
    quote.stills[0],
  )
  await act(async () =>
    host.querySelector<HTMLElement>('.da-footer [role=checkbox]')!.click(),
  )
  await click('返回修改')
  expect(sample()).toBeNull()
  expect(director.plan).not.toHaveBeenCalled()
  await click('预览发送内容')
  await settle(() => !!find('发送并规划'))
  expect(find('发送并规划')!.disabled).toBe(true)
  await accept()
  expect(router!.state.location.search).toBe(
    baseLink.slice(1) + '&mission=' + ongoing.id,
  )
  expect(director.plan).toHaveBeenCalledTimes(1)
  expect(vi.mocked(director.plan).mock.calls[0][3]).toMatchObject({
    proof: quote.proof,
    accept_metered: true,
    calls: 1,
  })
  expect(director.batch).not.toHaveBeenCalled()
  expect(director.preflight).not.toHaveBeenCalled()
})
it('compares changed actions, restores just that shot and keeps manual settings when skipped or returning', async () => {
  const parent = newId()
  const current = {
    ...ongoing,
    parent_id: parent,
    scope: { ...ongoing.scope, previous_id: parent },
  }
  const response: MissionDetail = {
    mission: current,
    baseline: [beat, { ...beat, target_id: b }],
    assets: [],
    shoots: [],
  }
  vi.mocked(director.detail).mockResolvedValue(response)
  await mount()
  await enter()
  await accept()
  expect(host.textContent).toContain('1 项有变化 · 1 项沿用')
  await click('定位下一处变化')
  expect(host.textContent).toContain('上版建议 · 缓推定焦 · 85%')
  const list = host.querySelector<HTMLElement>('.da-panel .da-scroll')!
  const selected = list.querySelector<HTMLElement>(
    '.da-beat[data-selected="true"]',
  )!
  const rect = (top: number, height: number) =>
    ({ top, height, bottom: top + height }) as DOMRect
  vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(rect(120, 220))
  vi.spyOn(selected, 'getBoundingClientRect').mockReturnValue(rect(400, 250))
  // Re-selecting the only changed row should return to its heading, even if it is already active.
  await click('定位下一处变化')
  expect(list.scrollTop).toBe(280)
  await click('恢复上版建议')
  expect(host.textContent).toContain('与上一版的执行内容相同')
  await click('反向运镜')
  await click('跳过这项 · 镜头 02')
  await click('加入试拍 · 镜头 02')
  expect(find('反向运镜')!.getAttribute('aria-pressed')).toBe('true')
  await click('补充要求')
  expect(host.textContent).toContain('沿用上一版建议')
  await click('返回修改')
  await settle(() => !!find('反向运镜'))
  expect(find('反向运镜')!.getAttribute('aria-pressed')).toBe('true')
  expect(director.batch).not.toHaveBeenCalled()
})
it('never restores a paid generation tool, silently changes a title pick or compares only prose', () => {
  const [row] = decorate(rev, subjects(rev, caps, library))
  expect(
    restoreLocal({ ...beat, source: 'relight' }, row, ongoing),
  ).toBeUndefined()
  expect(restoreLocal({ ...beat, target_id: b }, row, ongoing)).toBeUndefined()
  expect(restoreLocal({ ...beat, source: null }, row, ongoing)).toBeNull()
  expect(differs({ ...beat, reason: 'New prose' }, beat)).toBe(false)
  expect(preferredVariant([0, 1, 2], 1)).toBe(1)
  expect(preferredVariant([0, 2], 1)).toBe(0)
  expect(preferredVariant([], 1)).toBeUndefined()
})
it('shows both full versions for a title change while keeping the wipe available', async () => {
  const element = (
    <SessionProvider space={space} data={data} caps={caps}>
      <FrameReview
        startPaired
        previousRatio={16 / 9}
        ratio={16 / 9}
        before={<span>Old</span>}
        after={<span>New</span>}
      />
    </SessionProvider>
  )
  router = createMemoryRouter([{ path: '/', element }])
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <RouterProvider router={router!} />
      </QueryClientProvider>,
    ),
  )
  expect(host.querySelectorAll('.cs-comparison figcaption')).toHaveLength(2)
  expect(host.querySelector('input[type=range]')).toBeNull()
  await click('滑动')
  expect(host.querySelector('input[type=range]')).not.toBeNull()
})
