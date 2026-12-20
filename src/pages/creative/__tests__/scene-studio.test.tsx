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
import { describePlacement } from '../scene-edits'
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
