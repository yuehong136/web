import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { PIN_LIMIT, type Role } from '@/api/creative-script'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { ApplyLook } from '../scene-scope'
import { SessionProvider, useSession } from '../session'
import { type DeskStore, isDirty } from '../desk'
import { appendShots, indexCut } from '../timeline'
import { groupShots, sceneTree } from '../scene-tree'
import { blank, caps, data, library, picture, space } from './studio-fixtures'

function cut() {
  const doc = groupShots(
    appendShots(
      blank,
      Array.from({ length: 68 }, (_, i) => ({
        asset: picture,
        title: 'Shot ' + (i + 1),
        frames: 16,
        scene: i < 40 ? 'Wind' : 'Dock ' + (i + 1),
      })),
    ).document,
    'Part',
  )
  const role = (): Role => ({
    id: newId(),
    kind: 'prop',
    versions: ['A', 'B'].map((name) => ({
      id: newId(),
      name,
      note: '',
      asset_id: null,
    })),
  })
  const extra = Array.from({ length: PIN_LIMIT }, role)
  const sail = role()
  doc.book!.roles = [sail, ...extra]
  const pin = (r: Role, v = 0, exception = '') => ({
    role_id: r.id,
    version_id: r.versions[v].id,
    exception,
  })
  const { clips } = doc
  clips[1].locked = true
  clips[2].script!.pins = [pin(sail, 0, 'Flashback')]
  clips[3].script!.pins = [pin(sail, 1)]
  clips[6].script!.pins = extra.map((r) => pin(r))
  clips[7].script!.pins = [pin(sail), ...clips[6].script!.pins.slice(1)]
  clips[67].script!.pins = [pin(sail)]
  return doc
}

let root: Root,
  host: HTMLDivElement,
  dialog: ReturnType<typeof stubNativeDialog>,
  store: DeskStore,
  client: QueryClient
const close = vi.fn()
async function mount(at = 0) {
  const doc = cut()
  const tree = sceneTree(doc, indexCut(doc, library))
  const item = tree.blocks.flatMap((b) => b.items)[at]
  const snapshot = { ...data, revision: { ...data.revision, document: doc } }
  function View() {
    const s = useSession()
    useLayoutEffect(() => {
      store = s.store
    }, [s])
    return (
      <ApplyLook
        tree={tree}
        item={item}
        block={tree.locate.get(item.clip.id)!}
        close={close}
        role={doc.book!.roles[0]}
      />
    )
  }
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider data={snapshot} caps={caps} space={space}>
            <View />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  return doc
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  dialog = stubNativeDialog()
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  dialog.restore()
  host.remove()
  client.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})
async function click(name: string) {
  const b = Array.from(
    document.querySelectorAll<HTMLButtonElement>('dialog button'),
  ).find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name,
  )
  expect(b, name).toBeTruthy()
  expect(b?.disabled, name).toBe(false)
  await act(async () => b!.click())
}
const count = () => document.querySelectorAll('dialog .cs-scope-row').length
const status = () => document.querySelector('dialog output')?.textContent
it('includes only visible eligible shots in a split scene, with an independent undo', async () => {
  const doc = await mount()
  expect(count()).toBe(32)
  await click('Part 1 · Wind · 本页')
  expect(status()).toContain('已选 28 镜')
  await click('查看下页')
  expect(status()).toContain('28 项在当前页外')
  await click('应用到 28 镜')
  expect(close).toHaveBeenCalledOnce()
  const clips = store.getState().doc.clips
  const v2 = doc.book!.roles[0].versions[1].id
  for (const [i, clip] of clips.entries()) {
    if ([1, 2, 3, 6].includes(i) || i >= 32) expect(clip).toEqual(doc.clips[i])
    else expect(clip.script!.pins.at(-1)?.version_id).toBe(v2)
  }
  expect(clips[7].script!.pins).toHaveLength(PIN_LIMIT)
  await act(async () => store.getState().undo())
  expect(isDirty(store.getState())).toBe(false)
})
it('starts on the anchor page and keeps explicit exceptions across filters', async () => {
  await mount(67)
  expect(count()).toBe(4)
  expect(
    document.querySelector('dialog [aria-current=true]')?.textContent,
  ).toContain('Shot 68')
  await click('例外')
  expect(count()).toBe(1)
  expect(document.querySelector('dialog .cs-scope-group')).toBeNull()
  await click('选择第 3 镜 · Shot 3')
  expect(status()).toContain('原有例外将清除')
  await click('查看已选')
  expect(count()).toBe(2)
  await click('返回筛选')
  expect(count()).toBe(1)
  await click('已用其他版本')
  expect(count()).toBe(2)
  await click('已关联')
  expect(count()).toBe(2)
  expect(status()).not.toContain('原有例外将清除')
  await click('应用到 2 镜')
  expect(store.getState().doc.clips[2].script!.pins[0].exception).toBe(
    'Flashback',
  )
})
