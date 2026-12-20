import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query'
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { creative, newId } from '@/api/creative'
import {
  shoots,
  type Shoot,
  type Direction,
  type ShootModel,
} from '@/api/creative-shoots'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { keyOf } from '../common'
import type { DeskStore } from '../desk'
import { SessionProvider, useSession } from '../session'
import { TakeWorkspace } from '../take-workspace'
import { useShoots } from '../use-shoots'
import { space, caps, data, picture, alternate, rev } from './studio-fixtures'

let root: Root,
  host: HTMLDivElement,
  desk: DeskStore,
  cache: QueryClient,
  dialog: ReturnType<typeof stubNativeDialog>
const image: ShootModel = {
  id: newId(),
  name: 'A',
  provider: 'OpenAI',
  instance: 'test',
  routes: ['mask', 'markup', 'whole'],
}
const motion: ShootModel = {
  ...image,
  id: newId(),
  name: 'B',
  provider: 'VolcEngine',
  routes: ['pair', 'first', 'references'],
}
const ideas: ShootModel = { ...image, id: newId(), routes: ['ideas'] }
const modelList = [image, motion, ideas]
function offer(d: Direction, previous_unknown = false): Shoot {
  const paid = !!d.model_id
  return {
    id: newId(),
    state: 'quoted',
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 900000).toISOString(),
    proof: 'a'.repeat(64),
    stopping: false,
    scope: {
      adapter: 'studio-shoot/1',
      action: d.action,
      route:
        d.action === 'edit'
          ? d.mode
          : d.action === 'motion'
            ? 'first'
            : 'camera',
      track: 'v1',
      source_id: picture.id,
      start: d.start,
      branch_id: rev.branch_id,
      number: 1,
      direction: d,
      provider: 'OpenAI',
      instance: 'test',
      model: 'A',
      size: [1280, 720],
      seconds: d.action === 'motion' ? 4 : 0,
      cost: {
        amount_micros: null,
        calls: paid ? d.variants.length : 0,
        currency: paid ? 'USD' : null,
        basis: paid ? 'metered' : 'local',
        source: null,
      },
      selected_pixels: null,
      previous_unknown,
    },
    items: d.variants.map(() => ({ state: 'waiting' })),
  }
}
function Scene() {
  const session = useSession()
  useLayoutEffect(() => {
    desk = session.store
  }, [session.store])
  return <TakeWorkspace feed={useShoots()} wide leave={() => {}} />
}
const find = (name: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name,
  )
const click = async (name: string) => {
  const b = find(name)
  expect(b?.disabled, name).toBe(false)
  await act(async () => b!.click())
}
const settled = async (ready: () => boolean) =>
  vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0))
      })
      expect(ready()).toBe(true)
    },
    { timeout: 2600, interval: 16 },
  )
const input = () =>
  document.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="创作要求"]',
  )!
async function typeText(text: string, el = input()) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function keyboard(el: Element, key: string, ime = false) {
  await act(async () => {
    el.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        isComposing: ime,
      }),
    )
  })
}
function Project() {
  const { data: snapshot } = useQuery({
    queryKey: keyOf(space.owner, space.pid),
    queryFn: async () => data,
    initialData: data,
    enabled: false,
  })
  return (
    <SessionProvider
      space={space}
      data={snapshot}
      caps={{ ...caps, shoots: true }}
    >
      <Scene />
    </SessionProvider>
  )
}
async function mount() {
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <Project />
      </QueryClientProvider>,
    ),
  )
  await settled(() => !!input())
}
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
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  cache.setQueryData(keyOf(space.owner, space.pid), data)
  dialog = stubNativeDialog()
  vi.spyOn(shoots, 'catalog').mockResolvedValue(modelList)
  vi.spyOn(shoots, 'recent').mockResolvedValue({ items: [], assets: [] })
  vi.spyOn(shoots, 'frame').mockResolvedValue(new Blob())
  vi.spyOn(shoots, 'quote').mockImplementation(async (_, d) => offer(d))
  vi.spyOn(shoots, 'approve').mockImplementation(async (_, r) => r)
})
afterEach(async () => {
  await act(async () => root.unmount())
  cache.clear()
  dialog.restore()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('handles IME, two variants, explicit consent and duplicate clicks at the actual submission button', async () => {
  await mount()
  await typeText('保留小船')
  await keyboard(input(), 'Enter', true)
  await click('复制成另一版')
  await typeText('保留云层')
  expect(shoots.quote).not.toHaveBeenCalled()
  await click('检查范围与费用')
  await settled(() => !!find('确认调用 2 次'))
  expect(find('确认调用 2 次')?.disabled).toBe(true)
  expect(shoots.approve).not.toHaveBeenCalled()
  await click('取消')
  await settled(() => !find('确认调用 2 次'))
  expect(input().value).toBe('保留云层')
  await click('检查范围与费用')
  await settled(() => !!find('确认调用 2 次'))
  const box = document.querySelector<HTMLButtonElement>('[role="checkbox"]')!
  await act(async () => box.click())
  const ok = find('确认调用 2 次')!
  expect(ok.disabled).toBe(false)
  await act(async () => {
    ok.click()
    ok.click()
  })
  await settled(() => vi.mocked(shoots.approve).mock.calls.length === 1)
  const [, r, d, consent] = vi.mocked(shoots.approve).mock.calls[0]
  expect(d.variants.map((v) => v.prompt)).toEqual(['保留小船', '保留云层'])
  expect(consent).toEqual({
    accept_metered: true,
    accept_unknown: false,
    acknowledge_previous: false,
  })
  expect(r.scope.cost.calls).toBe(2)
  expect(desk.getState().doc).toBe(rev.document)
})

it('binds mark and range hotkeys to this tool only, and keeps references separate from a text-only request', async () => {
  await mount()
  const panel = host.querySelector('section.cs-direct')!
  await keyboard(panel, 'ArrowRight')
  await keyboard(panel, 'i')
  await keyboard(panel, 'ArrowRight')
  await keyboard(panel, 'o')
  await click('局部重绘')
  await keyboard(host.querySelector('svg.edit-overlay')!, 'Enter')
  const note = host.querySelector<HTMLTextAreaElement>(
    'textarea:not([aria-label="创作要求"])',
  )!
  await typeText('保留礁石', note)
  await typeText('沿海')
  await keyboard(input(), 'ArrowRight')
  await click('检查范围与费用')
  await settled(() => !!find('确认调用一次'))
  const request = vi.mocked(shoots.quote).mock.calls[0][1]
  expect(request).toMatchObject({
    start: 1,
    end: 3,
    frame: 2,
    mode: 'mask',
    marks: [{ kind: 'box', note: '保留礁石' }],
  })
  const disclosure = document.querySelector('.cs-take-approval')!
  expect(disclosure.querySelector('svg mask')).toBeTruthy()
  expect(disclosure.textContent).toContain('保留礁石')
  expect(disclosure.textContent).toContain('所选整帧')
  expect(disclosure.textContent).not.toContain('0 张参考图')
  expect(shoots.frame).toHaveBeenCalledWith(
    space.pid,
    rev.id,
    request.target_id,
    2,
    expect.anything(),
  )
  await click('取消')
  await settled(() => !find('确认调用一次'))
  await click('给我几个方向')
  await settled(() => !!find('确认调用一次'))
  expect(document.querySelector('.cs-consent-inputs')).toBeNull()
  expect(
    document.querySelector('.cs-take-approval')?.textContent,
  ).not.toContain('保留礁石')
  expect(vi.mocked(shoots.quote).mock.calls[1][1]).toMatchObject({
    action: 'ideas',
    model_id: ideas.id,
    marks: [],
    reference_ids: [],
    mode: 'whole',
  })
  expect(shoots.approve).not.toHaveBeenCalled()
})

it('constrains motion to a verified role, confirms time separately and never submits when switching tools', async () => {
  await mount()
  await click('生成片段')
  await typeText('camera left')
  await click('首尾帧')
  expect(find('检查范围与费用')?.disabled).toBe(true)
  await click('多参考')
  expect(find('检查范围与费用')?.disabled).toBe(true)
  await click('首帧')
  await click('检查范围与费用')
  await settled(() => !!find('确认调用一次'))
  expect(document.body.textContent).toContain('4 秒无声视频')
  expect(vi.mocked(shoots.quote).mock.calls[0][1]).toMatchObject({
    model_id: motion.id,
    action: 'motion',
    reference_ids: [],
    last_id: null,
    resolution: '480p',
  })
  expect(shoots.approve).not.toHaveBeenCalled()
})

it('treats a result as media until a specific range is auditioned and preserves the original shot when discarded', async () => {
  const direction = {
    target_id: rev.document.clips[0].id,
    revision_id: rev.id,
    action: 'edit',
    start: 7,
    end: 26,
    frame: 7,
    variants: [{}],
  } as Direction
  const r = offer(direction)
  r.state = 'complete'
  r.items = [{ state: 'complete', asset_id: alternate.id }]
  vi.mocked(shoots.recent).mockResolvedValue({
    items: [r],
    assets: [alternate],
  })
  await mount()
  await click('试拍记录')
  await click('对比候选 A')
  expect(desk.getState().trial).toBe(null)
  await click('放回剪辑试放')
  const preview = desk.getState().trial!.edit
  expect(preview.frame).toBe(7)
  expect(preview.document.clips[1].frames).toBe(19)
  expect(preview.document.audio).toBe(rev.document.audio)
  await act(async () => desk.getState().discard())
  expect(desk.getState().doc).toBe(rev.document)
})

it('turns suggestions into editable variants with one undo and never approves a batch implicitly', async () => {
  const r = offer({
    action: 'ideas',
    model_id: ideas.id,
    revision_id: rev.id,
    target_id: rev.document.clips[0].id,
    frame: 0,
    start: 0,
    end: 48,
    variants: [{}],
  } as Direction)
  r.state = 'complete'
  r.scope.route = 'ideas'
  r.items = [
    {
      state: 'complete',
      ideas: ['映在海面', '横越海峡', '凝视远方'].map((instruction) => ({
        label: instruction,
        instruction,
      })),
    },
  ]
  vi.mocked(shoots.recent).mockResolvedValue({ items: [r], assets: [] })
  await mount()
  await typeText('清晨短片')
  await click('试拍记录')
  await click('填入方案 A–C')
  expect(input().value).toBe('映在海面')
  await click('方案 C')
  expect(input().value).toBe('凝视远方')
  await click('撤销套用')
  expect(input().value).toBe('清晨短片')
  expect(find('方案 B')).toBeUndefined()
  await click('试拍记录')
  await click('填入方案 A–C')
  await click('试拍记录')
  expect(find('填入方案 A–C')).toBeUndefined()
  await click('试拍记录')
  await click('方案 B')
  await typeText('掠过海岸')
  expect(find('撤销套用')).toBeUndefined()
  expect(shoots.quote).not.toHaveBeenCalled()
  await click('检查范围与费用')
  await settled(() => !!document.querySelector('dialog'))
  expect(
    vi.mocked(shoots.quote).mock.calls[0][1].variants.map((v) => v.prompt),
  ).toEqual(['映在海面', '掠过海岸', '凝视远方'])
  expect(shoots.approve).not.toHaveBeenCalled()
})

it('observes a poster mounted after polling and never reports storage while waiting', async () => {
  const seen = vi.fn(),
    disconnect = vi.fn()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = seen
      disconnect = disconnect
    },
  )
  const r = offer({
    action: 'camera',
    revision_id: rev.id,
    target_id: rev.document.clips[0].id,
    frame: 12,
    start: 12,
    end: 60,
    variants: [{}],
  } as Direction)
  Object.assign(r.scope, { model: null, instance: null, provider: null })
  r.state = 'queued'
  vi.mocked(shoots.recent).mockResolvedValue({ items: [r], assets: [] })
  await mount()
  await settled(() => !!find('查看本次试拍'))
  expect(input().closest('fieldset')?.disabled).toBe(false)
  await typeText('准备下一版')
  expect(find('检查范围与费用')?.disabled).toBe(true)
  expect(find('给我几个方向')?.disabled).toBe(true)
  expect(shoots.quote).not.toHaveBeenCalled()
  await click('试拍记录')
  await settled(() => !!document.querySelector('.cs-missing-take'))
  expect(host.textContent).not.toContain('已加入项目素材')
  vi.mocked(shoots.recent).mockResolvedValue({
    items: [
      {
        ...r,
        state: 'complete',
        items: [{ state: 'complete', asset_id: alternate.id }],
      },
    ],
    assets: [alternate],
  })
  await click('刷新任务')
  await settled(() => !!find('对比候选 A'))
  expect(seen).toHaveBeenCalledWith(find('对比候选 A'))
  expect(host.textContent).toContain('已加入项目素材')
  await click('试拍记录')
  expect(input().value).toBe('准备下一版')
  expect(find('检查范围与费用')?.disabled).toBe(false)
  await click('试拍记录')
  await act(async () => {
    find('返回调整')!.click()
  })
  expect(disconnect).toHaveBeenCalled()
})

it('loads the exact earlier revision for comparison without enabling stale adoption', async () => {
  const old = { ...rev, id: newId() }
  const request = vi.spyOn(creative, 'revision').mockResolvedValue(old)
  const r = offer({
    action: 'camera',
    revision_id: old.id,
    target_id: rev.document.clips[0].id,
    frame: 12,
    start: 12,
    end: 60,
    variants: [{}],
  } as Direction)
  r.state = 'complete'
  r.items = [{ state: 'complete', asset_id: alternate.id }]
  vi.mocked(shoots.recent).mockResolvedValue({
    items: [r],
    assets: [alternate],
  })
  await mount()
  await click('试拍记录')
  expect(request).not.toHaveBeenCalled()
  await click('对比候选 A')
  await settled(() => !!find('并排'))
  expect(request).toHaveBeenCalledWith(
    space.pid,
    old.id,
    expect.any(AbortSignal),
  )
  expect(find('放回剪辑试放')).toBeUndefined()
  await click('继续创作')
  await settled(() => !!find('添加为精修参考图'))
  await click('添加为精修参考图')
  await settled(() => !!input())
  expect(shoots.quote).not.toHaveBeenCalled()
  await typeText('沿用参考图的风格')
  await click('检查范围与费用')
  await settled(() => !!find('确认调用一次'))
  expect(vi.mocked(shoots.quote).mock.calls[0][1]).toMatchObject({
    revision_id: rev.id,
    target_id: rev.document.clips[0].id,
    action: 'edit',
    reference_ids: [alternate.id],
    variants: [{ prompt: '沿用参考图的风格' }],
  })
  expect(document.querySelectorAll('.cs-consent-inputs figure')).toHaveLength(2)
  expect(shoots.approve).not.toHaveBeenCalled()
  expect(desk.getState().doc).toBe(rev.document)
})

it.each([false, true])(
  'continues with the retained raw still only when first-frame generation is available (%s)',
  async (enabled) => {
    const r = offer({
      action: 'edit',
      revision_id: rev.id,
      target_id: rev.document.clips[1].id,
      frame: 0,
      start: 0,
      end: 24,
      variants: [{}],
    } as Direction)
    r.state = 'complete'
    const movie = {
      ...picture,
      id: newId(),
      kind: 'video' as const,
      properties: { ...picture.properties, frames: 24 },
    }
    r.items = [{ state: 'complete', asset_id: movie.id, raw_id: alternate.id }]
    vi.mocked(shoots.recent).mockResolvedValue({
      items: [r],
      assets: [movie, alternate],
    })
    vi.mocked(shoots.catalog).mockResolvedValue(enabled ? modelList : [image])
    await mount()
    await click('试拍记录')
    await settled(() => !!find('对比候选 A'))
    await click('对比候选 A')
    expect(host.querySelector('.cs-compare-origin')?.textContent).toContain('B')
    await click('继续创作')
    await settled(() => !!find('添加为精修参考图'))
    expect(document.body.textContent).toContain('用于 01 · A')
    expect(!!find('用作视频首帧')).toBe(enabled)
    if (enabled) {
      await click('用作视频首帧')
      await settled(() => !!input())
      expect(shoots.quote).not.toHaveBeenCalled()
      await typeText('pan left')
      await click('检查范围与费用')
      await settled(() => !!find('确认调用一次'))
      expect(vi.mocked(shoots.quote).mock.calls[0][1]).toMatchObject({
        first_id: alternate.id,
        reference_ids: [],
        action: 'motion',
        target_id: rev.document.clips[0].id,
      })
    }
    expect(shoots.approve).not.toHaveBeenCalled()
    expect(desk.getState().doc).toBe(rev.document)
  },
)

it('separates currencies and partial estimates without treating missing prices as free', async () => {
  const d = {
    action: 'edit',
    model_id: image.id,
    revision_id: rev.id,
    target_id: rev.document.clips[0].id,
    start: 0,
    end: 48,
    frame: 0,
    variants: [{}, {}, {}],
  } as Direction
  const a = offer(d),
    b = offer({ ...d, model_id: newId(), variants: d.variants.slice(0, 1) })
  const sent = { state: 'complete', submitted: true } as const
  a.state = 'partial'
  a.items = [
    { ...sent, cost_micros: 11545, currency: 'USD' },
    { state: 'uncertain', submitted: true },
    { state: 'stopped' },
  ]
  b.state = 'complete'
  b.scope.model = 'B'
  b.items = [{ ...sent, cost_micros: 180000, currency: 'CNY' }]
  vi.mocked(shoots.recent).mockResolvedValue({ items: [a, b], assets: [] })
  await mount()
  await click('试拍记录')
  await settled(() => !!find('本页试拍费用估算'))
  expect(host.textContent).toContain('已知估算 $0.011545')
  await click('本页试拍费用估算')
  const summary = document.querySelector('.cs-recent-detail')?.textContent
  expect(summary).toContain('已提交 3 次模型调用')
  expect(summary).toContain('1 次待核对')
  expect(summary).toContain('$0.011545')
  expect(summary).toContain('¥0.18')
  expect(summary).not.toContain('$0.191545')
  expect(shoots.quote).not.toHaveBeenCalled()
})
