import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sceneRuns, type Offer, type SceneRun } from '@/api/creative-runs'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { SceneStudio } from '../scene-studio'
import { useSession, SessionProvider } from '../session'
import { isDirty, type DeskStore } from '../desk'
import { keyOf } from '../common'
import { newId } from '@/api/creative'
import { addVersion, bind, createLine, changeLine } from '../scene-edits'
import { describePlacement } from '../shot-details'
import { indexCut } from '../timeline'
import { groupShots, divide } from '../scene-tree'
import {
  frozenRun,
  audio,
  data,
  documentA,
  space,
  caps,
  library,
} from './studio-fixtures'

let root: Root,
  host: HTMLDivElement,
  desk: DeskStore,
  client: QueryClient,
  dialog: ReturnType<typeof stubNativeDialog>
const save = vi.fn()
function TestView() {
  const { store } = useSession()
  useLayoutEffect(() => {
    desk = store
  }, [store])
  return <SceneStudio focus={false} compact={false} showIndex save={save} />
}
const grouped = groupShots(documentA, '第')
async function mount(doc = grouped) {
  const snapshot = { ...data, revision: { ...data.revision, document: doc } }
  client.setQueryData(keyOf(space.owner, space.pid), snapshot)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider
            data={snapshot}
            caps={{ ...caps, production: true }}
            space={space}
          >
            <TestView />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}
const button = (name: string) =>
  [...document.querySelectorAll('button,[role=radio]')].find(
    (e) => (e.getAttribute('aria-label') ?? e.textContent)?.trim() === name,
  ) as HTMLButtonElement | undefined
async function click(name: string) {
  const el = button(name)
  expect(el, name).toBeTruthy()
  expect(el!.disabled, name).toBeFalsy()
  await act(async () => el!.click())
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  dialog = stubNativeDialog()
  root = createRoot(host)
  vi.spyOn(sceneRuns, 'recent').mockResolvedValue({ items: [], assets: [] })
  vi.spyOn(sceneRuns, 'models').mockResolvedValue([])
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  dialog.restore()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('organizes an existing cut, loops only this scene and inserts after the current shot', async () => {
  await mount(documentA)
  await click('按镜头分场')
  const { doc } = desk.getState()
  expect(doc.book?.episodes[0].scenes).toHaveLength(2)
  await click('循环本场')
  expect(desk.getState()).toMatchObject({
    playing: true,
    loop: { start: 0, end: doc.clips[0].frames },
  })
  await click('循环本场')
  expect(desk.getState()).toMatchObject({ playing: false, loop: null })
  await click('添加分镜')
  const { clips } = desk.getState().doc
  expect(clips).toHaveLength(3)
  expect(clips[1].script?.scene_id).toBe(clips[0].script?.scene_id)
  expect(desk.getState().focus).toBe(clips[1].id)
  expect(desk.getState().doc.audio).toEqual(doc.audio)
})
it('opens saved episodes directly and follows the current shot without rewriting linked boards', async () => {
  await mount()
  expect(desk.getState().view).toBe('scenes')
  await click('下一场')
  expect(desk.getState().frame).toBe(grouped.clips[0].frames)
  const [a, b] = grouped.clips
  const both = {
    ...grouped,
    clips: [a, { ...b, shot_id: a.shot_id, take_id: a.take_id }],
  }
  const changed = describePlacement(both, b.id, 'note', 'Only the second shot')
  expect(changed.clips[0]).toEqual(a)
  expect(changed.clips[1].shot_id).not.toBe(a.shot_id)
  expect(changed.shots.at(-1)?.note).toBe('Only the second shot')
  expect(changed.shots.at(-1)?.takes[0].id).toBe(changed.clips[1].take_id)
  expect(changed.shots.at(-1)?.takes[0].asset_id).toBe(
    changed.shots[0].takes[0].asset_id,
  )
})

async function typeIn(
  el: HTMLInputElement | HTMLTextAreaElement,
  text: string,
) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype,
      'value',
    )!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
it('pins a visual reference, previews the range, then rolls back a scoped change independently', async () => {
  await mount()
  await click('设定')
  await click('新建设定')
  await click('道具')
  await typeIn(document.querySelector('dialog input[maxlength="120"]')!, 'Sail')
  await click('创建设定')
  const ref = desk.getState().doc.book!.roles[0]
  expect(ref.kind).toBe('prop')
  const read = () =>
    desk.getState().doc.clips.map((c) => c.script?.pins[0]?.version_id)
  expect(read()).toEqual([ref.versions[0].id, undefined])
  await click('查看版本与使用范围')
  await click('全部')
  expect(read()).toEqual([ref.versions[0].id, undefined])
  await click('应用到 1 镜')
  expect(read()).toEqual([ref.versions[0].id, ref.versions[0].id])
  await act(async () => desk.getState().undo())
  expect(read()).toEqual([ref.versions[0].id, undefined])
})

it('excludes intentional exceptions from defaults and group actions until explicitly selected', async () => {
  const id = newId()
  const look = { id: newId(), name: 'First', asset_id: null, note: '' }
  const book = addVersion(addVersion(grouped, id, 'prop', look), id, 'prop', {
    ...look,
    id: newId(),
    name: 'New',
  })
  const saved = bind(
    book,
    new Set([book.clips[0].id]),
    id,
    look.id,
    'Flashback',
  )
  await mount(saved)
  await click('设定')
  await click('查看版本与使用范围')
  expect(button('应用到 0 镜')?.disabled).toBe(true)
  await click('全部')
  expect(button('应用到 1 镜')?.disabled).toBe(false)
  await click('选择第 1 镜 · A')
  expect(button('应用到 2 镜')?.disabled).toBe(false)
  expect(document.querySelector('dialog')?.textContent).toContain(
    '原有例外将清除',
  )
})

it('edits a timed subtitle, nudges by one sample or one frame and keeps playback isolated', async () => {
  await mount()
  await click('台词')
  await typeIn(
    document.querySelector('textarea[aria-label="台词内容"]')!,
    '新潮已至。',
  )
  await click('添加台词')
  const line = () => desk.getState().doc.clips[0].script?.lines[0]
  expect(line()?.text).toBe('新潮已至。')
  expect(host.querySelector('.cs-subtitle')?.textContent).toContain(
    '新潮已至。',
  )
  const end = line()!.end
  const nudge = async (altKey: boolean) => {
    await act(async () => {
      button('台词终点')!.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'ArrowLeft',
          bubbles: true,
          altKey,
        }),
      )
    })
  }
  await nudge(true)
  await nudge(false)
  expect(line()?.end).toBe(end - 2001)
  await click('循环这句')
  expect(desk.getState().loop).toMatchObject({
    start: 0,
    end: grouped.clips[0].frames - 1,
  })
  await click('循环这句')
  await click('显示字幕')
  expect(line()?.subtitle).toBe(false)
  expect(host.querySelector('.cs-subtitle')).toBeNull()
  await click('删除这句台词')
  expect(line()).toBeUndefined()
  await act(async () => desk.getState().undo())
  expect(line()?.end).toBe(end - 2001)
})

it('recognizes an exact return to the saved sound range, including after undo and redo', async () => {
  const doc = structuredClone(grouped)
  doc.clips[0].script!.lines = [
    {
      id: newId(),
      text: '风',
      speaker: '',
      start: 0,
      end: 96000,
      subtitle: true,
      voice: { asset_id: audio.id, in_sample: 0, samples: 96000, volume: 100 },
    },
  ]
  await mount(doc)
  await click('台词')
  const start = host.querySelector<HTMLInputElement>(
    '.cs-voice-box input[type="number"]',
  )!
  await act(async () => {
    start.focus()
    start.value = '0.25'
    start.blur()
  })
  expect(isDirty(desk.getState())).toBe(true)
  await click('还原范围')
  expect(isDirty(desk.getState())).toBe(false)
  await act(async () => desk.getState().undo())
  expect(isDirty(desk.getState())).toBe(true)
  await act(async () => desk.getState().undo(true))
  expect(desk.getState().doc).toBe(desk.getState().base.document)
})

it('auditions the selected span, trims voice independently, and restores without changing subtitle timing', async () => {
  const doc = structuredClone(grouped)
  const line = {
    id: newId(),
    text: '回家。',
    speaker: '',
    subtitle: true,
    start: 500,
    end: 96500,
    voice: { asset_id: audio.id, in_sample: 500, samples: 64512, volume: 110 },
  }
  doc.clips[0].script!.lines = [line]
  await mount(doc)
  await click('台词')
  const ruler = host.querySelector<HTMLInputElement>(
    '[aria-label="试听位置 · 回家。"]',
  )!
  expect(ruler.max).toBe('64512')
  expect(button('试听录音 · 回家。')).toBeDefined()
  await act(async () => {
    ruler.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    )
  })
  expect(ruler.value).toBe('2000')
  const duration = host.querySelectorAll<HTMLInputElement>(
    '.cs-voice-box input[type="number"]',
  )[1]
  await act(async () => {
    duration.focus()
    duration.value = '0.42'
    duration.blur()
  })
  const current = () => desk.getState().doc.clips[0].script!.lines[0]
  expect(current()).toMatchObject({
    ...line,
    voice: { ...line.voice, samples: 20160 },
  })
  await click('还原范围')
  expect(current().voice).toMatchObject({
    in_sample: 0,
    samples: 96000,
    volume: 110,
  })
  expect(current().end).toBe(96500)
  expect(current().text).toBe(line.text)
})

async function available(name: string) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(button(name)?.disabled, name).toBe(false)
    },
    { timeout: 2600, interval: 15 },
  )
}
it('scopes the quote, limits approvals to one call and recovers a paused receipt', async () => {
  const model = {
    id: newId(),
    name: 'Reader',
    provider: 'OpenAI',
    instance: 'Team',
    modes: ['script' as const],
  }
  vi.mocked(sceneRuns.models).mockResolvedValue([model])
  let receipt: SceneRun
  const quote = vi
    .spyOn(sceneRuns, 'quote')
    .mockImplementation(async (_, selection, key): Promise<Offer> => ({
      key,
      selection,
      plan: {
        proof: '0'.repeat(64),
        model: model.name,
        steps: selection.targets.map((id, i) => ({
          target_id: id,
          clip_id: grouped.clips[i].id,
          scene_id: id,
          samples: 144000,
          shots: 1,
          estimate_micros: 300,
          cached: false,
          state: 'pending',
        })),
      },
    }))
  const start = vi
    .spyOn(sceneRuns, 'start')
    .mockImplementation(async (_, offer, count) => {
      receipt = {
        ...offer.plan,
        selection: offer.selection,
        revision_id: data.revision.id,
        id: newId(),
        epoch: 1,
        until: count,
        state: 'paused',
        created_at: data.revision.created_at,
        updated_at: data.revision.created_at,
      }
      receipt.steps[0] = {
        ...receipt.steps[0],
        state: 'ready',
        notes: { summary: 'Safe summary', attention: [], suggestions: [] },
      }
      vi.mocked(sceneRuns.recent).mockResolvedValue({
        items: [receipt],
        assets: [],
      })
      return receipt
    })
  const resume = vi
    .spyOn(sceneRuns, 'control')
    .mockImplementation(async (_, run) => ({ ...run, state: 'running' }))
  await mount()
  await click('任务')
  await available('审稿')
  await click('审稿')
  await click('全部')
  await available('核对任务')
  await click('核对任务')
  await available('确认调用 1 次')
  expect(quote.mock.calls[0][1]).toMatchObject({
    fields: [],
    mode: 'script',
    targets: grouped.book!.episodes[0].scenes.map((s) => s.id),
  })
  expect(start).not.toHaveBeenCalled()
  await click('确认调用 1 次')
  await available('核对并继续')
  expect(start).toHaveBeenCalledTimes(1)
  expect(start.mock.calls[0][1].key).toBe(quote.mock.calls[0][2])
  expect(start.mock.calls[0][2]).toBe(1)
  expect(host.textContent).toContain('Safe summary')
  await click('镜头')
  await click('任务')
  await available('核对并继续')
  await click('核对并继续')
  expect(resume).not.toHaveBeenCalled()
  await click('确认调用 1 次')
  expect(resume.mock.calls[0][2]).toBe('resume')
  expect(resume.mock.calls[0][4]).toBe(1)
  expect(start).toHaveBeenCalledTimes(1)
})
it('reads a line in the recommended voice and then shows what it cost', async () => {
  const cue = createLine(grouped.clips[0], 0, 'Goodnight')
  const doc = changeLine(grouped, grouped.clips[0].id, cue)
  const model = {
    id: newId(),
    name: 'gpt-realtime-2.1-mini',
    provider: 'OpenAI',
    instance: 'Team',
    modes: ['voice' as const],
  }
  vi.mocked(sceneRuns.models).mockResolvedValue([model])
  const step = {
    target_id: cue.id,
    clip_id: grouped.clips[0].id,
    scene_id: grouped.clips[0].script!.scene_id!,
    samples: cue.end - cue.start,
    characters: 9,
    estimate_micros: 643,
    cached: false,
    state: 'pending' as const,
  }
  const plan = { proof: '0'.repeat(64), model: model.name, steps: [step] }
  const quote = vi
    .spyOn(sceneRuns, 'quote')
    .mockImplementation(async (_, selection, key): Promise<Offer> => ({
      key,
      selection,
      plan,
    }))
  vi.spyOn(sceneRuns, 'start').mockImplementation(async (_, offer) => {
    const receipt: SceneRun = {
      ...plan,
      selection: offer.selection,
      revision_id: data.revision.id,
      id: newId(),
      epoch: 1,
      until: 1,
      state: 'complete',
      created_at: data.revision.created_at,
      updated_at: data.revision.created_at,
      steps: [
        {
          ...step,
          state: 'ready',
          asset_id: audio.id,
          tokens: 140,
          cost_usd: 0.000444,
          price_source: 'litellm',
        },
      ],
    }
    vi.mocked(sceneRuns.recent).mockResolvedValue({
      items: [receipt],
      assets: [audio],
    })
    return receipt
  })
  await mount(doc)
  await click('任务')
  await available('配音')
  await click('配音')
  await available('核对任务')
  await click('核对任务')
  expect(quote.mock.calls[0][1]).toMatchObject({
    mode: 'voice',
    voice: 'marin',
    model_id: model.id,
    targets: [cue.id],
  })
  await available('确认调用 1 次')
  expect(document.querySelector('dialog')?.textContent).toContain('$0.000643')
  await click('确认调用 1 次')
  await vi.waitFor(() => expect(host.textContent).toContain('140 tokens'))
  expect(host.textContent).toContain('$0.000444')
  expect(host.textContent).not.toContain('$0.000643')
})
it('keeps cross-episode selections explicit while filtering and opens a scope without a dispatch', async () => {
  const base = divide(grouped, indexCut(grouped, library).video[1], 'East')
  const cue = createLine(base.clips[1], 0, 'Goodnight')
  const doc = changeLine(base, base.clips[1].id, cue)
  const quote = vi.spyOn(sceneRuns, 'quote')
  const start = vi.spyOn(sceneRuns, 'start')
  await mount(doc)
  await click('全片总览')
  await click('缺配音 1')
  expect(document.querySelectorAll('.cs-overview-card')).toHaveLength(1)
  await click('选中匹配场次')
  await click('全部 2')
  await typeIn(
    document.querySelector<HTMLInputElement>('.cs-overview-actions input')!,
    'not found',
  )
  expect(document.querySelector('dialog')?.textContent).toContain(
    '另有 1 场未显示',
  )
  await click('只看已选')
  expect(document.querySelector('.cs-overview-card')?.textContent).toContain(
    'Goodnight',
  )
  await click('返回筛选')
  await click('重置筛选')
  await click('选中匹配场次')
  await click('预览')
  await available('核对任务')
  expect(desk.getState().sceneTask?.targets).toEqual(
    doc.clips.map((c) => c.script!.scene_id),
  )
  expect(
    document.querySelectorAll('.cs-run-pick[data-picked="true"]'),
  ).toHaveLength(2)
  expect(quote).not.toHaveBeenCalled()
  expect(start).not.toHaveBeenCalled()
  expect(isDirty(desk.getState())).toBe(false)
})
it('prepares only editable missing cues across the selected scenes', async () => {
  const [a, b] = grouped.clips
  const cue = createLine(b, 0, 'Hello')
  const doc = changeLine(
    changeLine(grouped, a.id, createLine(a, 0, 'Locked')),
    b.id,
    cue,
  )
  const locked = {
    ...doc,
    clips: doc.clips.map((c) => ({ ...c, locked: c.id === a.id })),
  }
  await mount(locked)
  await click('全片总览')
  await click('选中匹配场次')
  await click('补配音 · 1 句')
  expect(desk.getState().sceneTask).toMatchObject({
    mode: 'voice',
    targets: [cue.id],
  })
  await click('全片总览')
  await click('打开场次 B')
  expect(desk.getState()).toMatchObject({
    frame: a.frames,
    focus: b.id,
    scenePane: 'sceneShots',
  })
})

it('retrieves an older checkpoint and returns to the same filtered page without resuming', async () => {
  const { id, row, summary } = frozenRun(grouped)
  const after = newId()
  const list = vi
    .spyOn(sceneRuns, 'history')
    .mockImplementation(async (_pid, _branch, filter) =>
      filter.before
        ? { items: [summary], next: null }
        : { items: [], next: after },
    )
  const archived = vi
    .spyOn(sceneRuns, 'archived')
    .mockResolvedValue({ run: row, assets: [] })
  const resume = vi.spyOn(sceneRuns, 'control')
  await mount()
  await act(async () =>
    desk.setState({ sceneTask: { id: 'history' }, scenePane: 'sceneRuns' }),
  )
  await available('仅本版')
  await click('仅本版')
  await available('更早记录')
  await click('更早记录')
  await available('较新记录')
  expect(list.mock.calls.at(-1)?.[2]).toMatchObject({
    before: after,
    revision: data.revision.id,
  })
  await act(async () =>
    host.querySelector<HTMLButtonElement>('.cs-run-row')!.click(),
  )
  await available('核对并继续')
  expect(archived.mock.calls[0][2]).toBe(id)
  await click('任务记录')
  await available('较新记录')
  expect(button('仅本版')?.getAttribute('aria-pressed')).toBe('true')
  expect(document.activeElement).toBe(host.querySelector('.cs-run-row'))
  expect(resume).not.toHaveBeenCalled()
})

it('keeps a large voice selection explicit, reversible, and ordered across filters and pages', async () => {
  const doc = structuredClone(grouped)
  const clip = doc.clips[0]
  const first = createLine(clip, 0, 'First')
  clip.script!.lines = Array.from({ length: 65 }, (_, i) => ({
    ...first,
    id: newId(),
    start: i * 2000,
    end: i * 2000 + 1500,
    text: 'Voice ' + i,
    speaker: i === 64 ? 'Fisher' : 'Waves',
  }))
  const quote = vi
    .spyOn(sceneRuns, 'quote')
    .mockRejectedValue(new Error('mock'))
  vi.mocked(sceneRuns.models).mockResolvedValue([
    {
      id: newId(),
      name: 'Reader',
      provider: 'OpenAI',
      instance: 'Team',
      modes: ['voice'],
    },
  ])
  await mount(doc)
  await click('任务')
  await available('配音')
  await click('配音')
  const rows = () => host.querySelectorAll('.cs-run-pick')
  const search = () =>
    host.querySelector<HTMLInputElement>(
      'input[type=search][aria-label="搜索集、场次、镜头或台词"]',
    )!
  expect(host.textContent).toContain('已选 0 / 32')
  expect(rows()).toHaveLength(32)
  await click('展开选择范围')
  const jump = document.querySelector<HTMLInputElement>(
    'dialog [aria-label="跳至页码"]',
  )!
  jump.focus()
  await typeIn(jump, '3')
  await act(async () => jump.blur())
  expect(document.querySelectorAll('dialog .cs-run-pick')).toHaveLength(1)
  await click('完成选择')
  expect(rows()).toHaveLength(1)
  await click('查看上页')
  await click('查看上页')
  await click('选中本页 32 项')
  await click('查看下页')
  expect(button('配音第 1 镜 · Voice 32')?.disabled).toBe(true)
  await click('查看下页')
  expect(rows()).toHaveLength(1)
  await click('清空选择')
  await click('配音第 1 镜 · Voice 64')
  await click('查看上页')
  expect(host.textContent).toContain('其中 1 项在当前页外')
  expect(button('选中本页 32 项')).toBeUndefined()
  await click('配音第 1 镜 · Voice 33')
  await typeIn(search(), 'fIsHer')
  expect(rows()).toHaveLength(1)
  await click('查看已选')
  expect(rows()).toHaveLength(2)
  expect(rows()[0].textContent).toContain('Voice 33')
  expect(rows()[0].textContent).toContain('00:01.375')
  await click('返回筛选')
  expect(search().value).toBe('fIsHer')
  expect(rows()).toHaveLength(1)
  expect(quote).not.toHaveBeenCalled()
  expect(isDirty(desk.getState())).toBe(false)
})
