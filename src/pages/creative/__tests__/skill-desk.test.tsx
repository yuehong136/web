import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { creative, newId } from '@/api/creative'
import { jobs } from '@/api/creative-jobs'
import { shoots, type ShootModel } from '@/api/creative-shoots'
import type { SkillCard } from '@/api/creative-recipes'
import { studioSkills } from '@/api/creative-skills'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { keyOf } from '../common'
import { SessionProvider } from '../session'
import { Workspace } from '../workspace'
import { pack } from '../skill-model'
import { space, caps, data, rev } from './studio-fixtures'

let host: HTMLDivElement,
  root: Root,
  cache: QueryClient,
  dialog: ReturnType<typeof stubNativeDialog>,
  router: ReturnType<typeof createMemoryRouter>

const model: ShootModel = {
  id: newId(),
  name: 'Planner',
  provider: 'OpenAI',
  instance: 'Test',
  routes: ['ideas'],
}
const id = newId()
const move: SkillCard = {
  id,
  series_id: id,
  number: 1,
  binding: null,
  mine: true,
  visibility: 'private',
  created_at: rev.created_at,
  package: pack('红帆', {
    tool: 'camera/1',
    points: [
      { at: 0, x: 700, y: 600, zoom: 112 },
      { at: 7500, x: 700, y: 600, zoom: 136 },
      { at: 10000, x: 700, y: 600, zoom: 136 },
    ],
  }),
}
const shelf: Awaited<ReturnType<typeof studioSkills.list>> = {
  can_share: true,
  needs_binding: [],
  items: [move],
  next: null,
  evidence: {},
  builtins: {
    push: {
      tool: 'camera/1',
      points: [
        { at: 0, x: 500, y: 500, zoom: 100 },
        { at: 10000, x: 500, y: 500, zoom: 120 },
      ],
    },
    choreo: { tool: 'choreo/1', guide: 'Keep the horizon level' },
  },
}
const list = (name: string) =>
  Array.from(document.querySelectorAll('button')).filter(
    (b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name,
  )
const find = (name: string) => list(name)[0]
async function click(name: string) {
  const matches = list(name)
  expect(matches.length, name).toBe(1)
  expect(matches[0].disabled, name).toBe(false)
  await act(async () => matches[0].click())
}
async function settle(condition: () => boolean) {
  const until = Date.now() + 3500
  while (!condition() && Date.now() < until) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15))
    })
  }
  expect(condition()).toBe(true)
}
async function fill(
  node: HTMLTextAreaElement | HTMLInputElement,
  text: string,
) {
  await act(async () => {
    node.focus()
    Object.getOwnPropertyDescriptor(
      node instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype,
      'value',
    )!.set!.call(node, text)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function pressK() {
  await act(async () => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'k',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
}
async function mount(enabled = true) {
  await Promise.all([import('../take-workspace'), import('../skill-desk')])
  const element = (
    <SessionProvider
      space={space}
      data={data}
      caps={{ ...caps, shoots: true, skills: enabled }}
    >
      <Workspace />
    </SessionProvider>
  )
  router = createMemoryRouter([{ path: '/', element }])
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await pressK()
  if (enabled) await settle(() => !!find('使用 缓推定焦'))
}
const scrollMethods = ['scrollTo', 'scrollIntoView'] as const
const scroll = scrollMethods.map(
  (method) =>
    [
      method,
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, method),
    ] as const,
)
beforeEach(() => {
  for (const [name] of scroll)
    Object.defineProperty(HTMLElement.prototype, name, {
      value: vi.fn(),
      configurable: true,
    })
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
  vi.spyOn(creative, 'content').mockResolvedValue(new Blob())
  vi.spyOn(jobs, 'list').mockResolvedValue([])
  vi.spyOn(shoots, 'catalog').mockResolvedValue([model])
  vi.spyOn(shoots, 'recent').mockResolvedValue({ items: [], assets: [] })
  vi.spyOn(shoots, 'approve').mockRejectedValue(
    new Error('Unexpected submission'),
  )
  vi.spyOn(studioSkills, 'list').mockResolvedValue(shelf)
  vi.spyOn(studioSkills, 'quote').mockRejectedValue(
    new Error('Unexpected quote'),
  )
  vi.spyOn(studioSkills, 'inspect').mockImplementation(async (_, input) => ({
    ...input,
    provider: model.provider,
    model: model.name,
    instance: model.instance,
    route: 'ideas',
    size: [1280, 720],
    seconds: 0,
    cost: {
      basis: 'metered',
      currency: 'USD',
      calls: 1,
      source: 'litellm',
      amount_micros: null,
    },
  }))
})
afterEach(async () => {
  await act(async () => root.unmount())
  cache.clear()
  router.dispose()
  dialog.restore()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  for (const [name, prior] of scroll) {
    if (prior) Object.defineProperty(HTMLElement.prototype, name, prior)
    else Reflect.deleteProperty(HTMLElement.prototype, name)
  }
})

it('does not start a skill session via K on tenants without the capability', async () => {
  await mount(false)
  expect(host.querySelector('.cs-launch-take')).not.toBeNull()
  expect(host.querySelector('.cs-launch-skills')).toBeNull()
  expect(studioSkills.list).not.toHaveBeenCalled()
})

it('keeps one stage from picking through editing, and compares the changed hold at the same playhead', async () => {
  await mount()
  await click('使用 红帆')
  await click('编辑技能')
  expect(host.querySelectorAll('.sk-monitor')).toHaveLength(1)
  await click('转到关键帧 00:02:05')
  expect(find('关键帧 2')?.getAttribute('aria-pressed')).toBe('true')
  const field = host.querySelector<HTMLInputElement>('.sk-timing input')!
  await fill(field, '60')
  await act(async () => field.blur())
  expect(field.value).toBe('60')
  expect(host.querySelector('.sk-hold')?.textContent).toContain('0.5 秒')
  expect(host.querySelector('.sk-delta')?.textContent).toContain('53 → 60')
  await click('现用 v1')
  expect(find('转到关键帧 00:02:05')).toBeDefined()
  await click('预演')
  expect(find('转到关键帧 00:02:12')).toBeDefined()
  await click('固定停稳时长 · 0.5 秒')
  expect(host.querySelector('.sk-pin input')?.getAttribute('value')).toBe('12')
  expect(host.querySelector('.sk-hold')?.textContent).toContain(
    '结尾停稳已固定',
  )
  await click('改为按比例')
  expect(host.querySelector('.sk-pin')).toBeNull()
  await click('返回技能库')
  await click('放弃修改')
  expect(list('转到关键帧 00:02:05')).toHaveLength(1)
  expect(studioSkills.quote).not.toHaveBeenCalled()
  expect(shoots.approve).not.toHaveBeenCalled()
})

it('reverses a skill and gives manual mode its previous controls back on undo', async () => {
  await mount()
  await click('使用 红帆')
  await click('反向')
  expect(find('第 0 帧 · 放大 136%')).toBeDefined()
  await click('在手动模式微调')
  expect(find('还原手动参数')).toBeDefined()
  await click('还原手动参数')
  expect(find('还原手动参数')).toBeUndefined()
  expect(shoots.approve).not.toHaveBeenCalled()
})

it('keeps one-off input away from metadata and saves, locks switching, and retries a lost response once', async () => {
  let fail!: (reason: Error) => void
  const write = vi
    .spyOn(studioSkills, 'put')
    .mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject
        }),
    )
    .mockImplementationOnce(async (edit) => {
      const next: SkillCard = {
        ...move,
        id: newId(),
        series_id: newId(),
        package: edit.package,
        binding: model,
      }
      vi.mocked(studioSkills.list).mockResolvedValue({
        ...shelf,
        items: [next, move],
      })
      return next
    })
  await mount()
  await click('使用 一句话运镜')
  await settle(() => !!host.querySelector('.sk-estimate'))
  const input = () =>
    host.querySelector<HTMLTextAreaElement>('.sk-panel textarea')!
  await fill(input(), 'private note')
  await click('使用 红帆')
  await click('使用 一句话运镜')
  expect(input().value).toBe('private note')
  await click('另存为技能')
  expect(input().value).toBe('Keep the horizon level')
  expect(
    JSON.stringify(vi.mocked(studioSkills.inspect).mock.calls),
  ).not.toContain('private note')
  const save = find('保存技能')
  await act(async () => {
    save.click()
    save.click()
  })
  await settle(
    () => write.mock.calls.length === 1 && !!find('返回项目')?.disabled,
  )
  expect(host.querySelector('.sk-fields')?.hasAttribute('inert')).toBe(true)
  expect(JSON.stringify(write.mock.calls[0])).not.toContain('private note')
  expect(write.mock.calls[0][0].visibility).toBe('private')
  expect(write.mock.calls[0][0].model_id).toBe(model.id)
  await act(async () => fail(new Error('network')))
  await settle(() => !save.disabled && !find('返回项目')?.disabled)
  await click('保存技能')
  await settle(() => !!find('编辑技能'))
  expect(write).toHaveBeenCalledTimes(2)
  expect(write.mock.calls[1][1]).toBe(write.mock.calls[0][1])
  expect(studioSkills.quote).not.toHaveBeenCalled()
  expect(shoots.approve).not.toHaveBeenCalled()
})

it('requires separate metered consent even on a saved text-only route', async () => {
  const saved: SkillCard = {
    ...move,
    package: pack('海岸机位', { tool: 'choreo/1', guide: 'Stable' }),
    binding: model,
  }
  vi.mocked(studioSkills.list).mockResolvedValue({ ...shelf, items: [saved] })
  vi.mocked(studioSkills.quote).mockImplementation(async (_, input) => {
    const direction = {
      ...input,
      action: 'ideas' as const,
      mode: 'whole' as const,
      feather: 0,
      text_id: null,
      reference_ids: [],
      first_id: null,
      last_id: null,
      use_last: false,
      marks: [],
      keys: [],
      resolution: '720p' as const,
      variants: [
        {
          prompt: 'Stable\n\n' + input.skill.value,
          caption: null,
          picture_id: null,
        },
      ],
    }
    return {
      direction,
      offer: {
        id: newId(),
        state: 'quoted',
        proof: 'a'.repeat(64),
        created_at: rev.created_at,
        expires_at: new Date(Date.now() + 60000).toISOString(),
        stopping: false,
        scope: {
          adapter: 'studio-shoot/1',
          action: 'ideas',
          route: 'ideas',
          track: 'v1',
          source_id: null,
          start: input.start,
          branch_id: rev.branch_id,
          number: 1,
          direction,
          skill: {
            id,
            series_id: id,
            number: 1,
            title: saved.package.title,
            tool: 'choreo/1',
          },
          model: model.name,
          instance: model.instance,
          provider: model.provider,
          size: [1280, 720],
          seconds: 0,
          selected_pixels: null,
          previous_unknown: false,
          cost: {
            basis: 'metered',
            calls: 1,
            amount_micros: null,
            source: 'litellm',
            currency: 'USD',
          },
        },
        items: [{ state: 'waiting' }],
      },
    }
  })
  await mount()
  await click('使用 海岸机位')
  expect(find('核对调用').disabled).toBe(true)
  await fill(
    host.querySelector<HTMLTextAreaElement>('.sk-panel textarea')!,
    'A short pan',
  )
  await click('核对调用')
  await settle(() => !!find('确认调用一次'))
  expect(find('确认调用一次').disabled).toBe(true)
  const summary = document.querySelector('.cs-take-approval')!
  expect(summary.textContent).toContain('海岸机位 · v1')
  expect(summary.textContent).toContain('仅发送文字')
  expect(vi.mocked(studioSkills.quote).mock.calls[0][1].skill.source).toBe(id)
  await act(async () =>
    summary.querySelector<HTMLElement>('[role=checkbox]')!.click(),
  )
  expect(find('确认调用一次').disabled).toBe(false)
  await click('取消')
  expect(shoots.approve).not.toHaveBeenCalled()
  expect(
    host.querySelector<HTMLTextAreaElement>('.sk-panel textarea')!.value,
  ).toBe('A short pan')
})

// Use the same history panel reached from the skill tab. No private input is
// available in the receipt, even if the action used a model on another shot.
function withReceipt() {
  const direction = {
    revision_id: rev.id,
    target_id: rev.document.clips[0].id,
    start: 0,
    end: 72,
    frame: 0,
    action: 'camera' as const,
    model_id: null,
    mode: 'whole' as const,
    feather: 0,
    text_id: null,
    reference_ids: [],
    first_id: null,
    last_id: null,
    use_last: false,
    marks: [],
    keys: [],
    resolution: '720p' as const,
    language: 'zh' as const,
    variants: [{ caption: null, picture_id: null }],
    skill: {
      source: id,
      controls: { strength: 100, mirror: false, reverse: false },
    },
  }
  vi.mocked(shoots.recent).mockResolvedValue({
    assets: [],
    items: [
      {
        id: newId(),
        state: 'complete',
        proof: 'a'.repeat(64),
        created_at: rev.created_at,
        expires_at: rev.created_at,
        stopping: false,
        scope: {
          adapter: 'studio-shoot/1',
          action: 'camera',
          route: 'camera',
          track: 'v1',
          source_id: null,
          start: 0,
          branch_id: rev.branch_id,
          number: 1,
          direction,
          skill: {
            id,
            series_id: id,
            number: 1,
            title: move.package.title,
            tool: 'camera/1',
          },
          model: null,
          instance: null,
          provider: null,
          size: [1280, 720],
          seconds: 0,
          selected_pixels: null,
          previous_unknown: false,
          cost: {
            basis: 'local',
            calls: 0,
            amount_micros: null,
            source: null,
            currency: null,
          },
        },
        items: [{ state: 'complete' }],
      },
    ],
  })
}
const link = '查看技能来源 红帆 · v1'

it('opens the original private edition even outside the first page, with its own usage and a retired head', async () => {
  const latest: SkillCard = {
    ...move,
    id: newId(),
    number: 35,
    visibility: 'retired',
  }
  const lookup = vi.spyOn(studioSkills, 'source').mockResolvedValue({
    latest,
    selected: move,
    evidence: {
      [move.id]: { completed: 4, projects: 3, last: rev.created_at },
    },
  })
  vi.mocked(studioSkills.list).mockResolvedValue({ ...shelf, items: [latest] })
  vi.spyOn(studioSkills, 'history').mockResolvedValue({
    items: [latest],
    next: 6,
    evidence: {},
  })
  withReceipt()
  await mount()
  await click('试拍记录')
  expect(lookup).not.toHaveBeenCalled()
  await click(link)
  await settle(() => !!find('从 v1 恢复') && !find('从 v1 恢复').disabled)
  expect(lookup).toHaveBeenCalledTimes(1)
  expect(
    host.querySelector('.sk-versions [aria-pressed=true]')?.textContent,
  ).toContain('v1红帆')
  expect(host.querySelector('.sk-context')?.textContent).toContain(
    '4 次完成 · 3 个项目',
  )
  expect(studioSkills.quote).not.toHaveBeenCalled()
  expect(shoots.approve).not.toHaveBeenCalled()
})

it('leaves the take readable and does not fall forward if team access has ended', async () => {
  vi.spyOn(studioSkills, 'source').mockRejectedValue(
    new APIError(404, 'not_found', 'studio_not_found'),
  )
  withReceipt()
  await mount()
  await click('试拍记录')
  await click(link)
  await settle(() => host.textContent?.includes('这一版已停止共享') === true)
  expect(find(link)).toBeDefined()
  expect(host.querySelector('.sk-desk')).toBeNull()
  expect(studioSkills.quote).not.toHaveBeenCalled()
})

it('filters the shelf and returns focus on Escape without leaving the shot', async () => {
  await mount()
  const trigger = find('搜索技能')
  await click('搜索技能')
  const field = host.querySelector<HTMLInputElement>('input[type=search]')!
  expect(document.activeElement).toBe(field)
  await fill(field, '红帆')
  expect(find('使用 缓推定焦')).toBeUndefined()
  expect(find('使用 红帆')).toBeTruthy()
  const escape = (isComposing: boolean) =>
    act(async () => {
      field.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
          isComposing,
        }),
      )
    })
  await escape(true)
  expect(field.value).toBe('红帆')
  await escape(false)
  expect(field.value).toBe('')
  expect(document.activeElement).toBe(trigger)
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(find('使用 缓推定焦')).toBeTruthy()
  expect(studioSkills.quote).not.toHaveBeenCalled()
})

it('shows a localized import error and clears it as soon as the artist corrects the file', async () => {
  await mount()
  await click('导入技能')
  await settle(() => !!find('选择 JSON 文件'))
  const field = document.querySelector<HTMLTextAreaElement>('dialog textarea')!
  await fill(
    field,
    JSON.stringify({ ...move.package, model_id: 'other-tenant-id' }),
  )
  await click('检查文件')
  await settle(() => !!document.querySelector('dialog [role=alert]'))
  const alert = document.querySelector('dialog [role=alert]')!
  expect(alert.textContent).toContain('文件格式、版本或参数不受支持')
  expect(alert.textContent).not.toContain('other-tenant-id')
  const check = cache
    .getMutationCache()
    .getAll()
    .find((m) => m.state.status === 'error')
  expect(check?.meta?.errorFeedback).toBe(MutationErrorFeedback.Local)
  expect(find('载入')).toBeUndefined()
  await fill(field, JSON.stringify(move.package))
  expect(document.querySelector('dialog [role=alert]')).toBeNull()
  await click('检查文件')
  await settle(() => !!find('载入'))
  expect(studioSkills.quote).not.toHaveBeenCalled()
})
