import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sceneRuns } from '@/api/creative-runs'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { SceneStudio } from '../scene-studio'
import { useSession, SessionProvider } from '../session'
import { type DeskStore } from '../desk'
import { keyOf } from '../common'
import { newId } from '@/api/creative'
import { addVersion, bind, describePlacement } from '../scene-edits'
import { groupShots } from '../scene-tree'
import { data, documentA, space, caps } from './studio-fixtures'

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
