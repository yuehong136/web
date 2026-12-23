import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, createRef, useLayoutEffect, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError, apiClient } from '@/api/client'
import { creative, newId } from '@/api/creative'
import { teams } from '@/api/creative-team'
import type { Asset } from '@/api/creative-document'
import { jobs, type Receipt } from '@/api/creative-jobs'
import { imageArtworks } from '@/api/image-artworks'
import { imageGenerations } from '@/api/image-generations'
import { modelProvidersAPI } from '@/api/llm-providers'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { CopyActions } from '../take-media'
import {
  space,
  caps,
  picture,
  alternate,
  audio,
  library,
  blank,
  documentA,
  rev,
  data,
  card,
  receipt,
  model,
  preview,
} from './studio-fixtures'
import { Planner, eligible } from '../planner'
import { Generate, imagePresets } from '../generate'
import { buildProposal, Proposal } from '../proposal'
import { SessionProvider, useSession } from '../session'
import { SaveVersion, TrialBar } from '../versions'
import { indexCut, appendShots } from '../timeline'
import { libraryOf, type DeskStore } from '../desk'
import { keyOf } from '../common'
import { Deliver } from '../delivery'
import { Activity } from '../receipts'
import { Storyboard } from '../storyboard'
import { InlineCaption } from '../inline-caption'
import { ProjectLibrary } from '../project-library'
import { newLayer } from '../edit-policy'
import { FrameReview, ReviewStops } from '../frame-review'

let root: Root,
  host: HTMLDivElement,
  cache: QueryClient,
  desk: DeskStore,
  dialog: ReturnType<typeof stubNativeDialog>
function Child({
  children,
  handle,
}: {
  children: ReactNode
  handle: (s: DeskStore) => void
}) {
  const { store } = useSession()
  useLayoutEffect(() => handle(store), [handle, store])
  return <>{children}</>
}
async function mount(node: ReactNode, snapshot = data) {
  cache.setQueryData(keyOf(space.owner, space.pid), snapshot)
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <MemoryRouter>
          <SessionProvider
            data={snapshot}
            caps={caps}
            space={space}
            start={{ pid: space.pid, mode: 'agent', goal: 'Make a shot' }}
          >
            <Child
              handle={(s) => {
                desk = s
              }}
            >
              {node}
            </Child>
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}
const buttons = (name: string) =>
  [...document.querySelectorAll('button')].filter(
    (el) => (el.getAttribute('aria-label') ?? el.textContent)?.trim() === name,
  )
async function click(name: string) {
  const button = buttons(name).at(-1)
  expect(button?.disabled, name).toBe(false)
  await act(async () => button!.click())
}
async function settle(ready: () => boolean) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0))
      })
      expect(ready()).toBe(true)
    },
    { interval: 10, timeout: 2200 },
  )
}
async function fill(
  node: HTMLTextAreaElement | HTMLInputElement,
  text: string,
) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      node instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype,
      'value',
    )!.set!.call(node, text)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  dialog = stubNativeDialog()
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(jobs, 'planners').mockResolvedValue({
    items: [
      { id: model.id, name: 'planner', provider: 'OpenAI', instance: 'a' },
    ],
    max_output: 2400,
  })
  vi.spyOn(jobs, 'list').mockResolvedValue([])
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  dialog.restore()
  cache.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('requires explicit consent, never shares unselected media, and previews only a user choice', async () => {
  const request = vi.spyOn(jobs, 'request').mockImplementation(async () => {
    vi.mocked(jobs.list).mockResolvedValue([receipt])
    return receipt
  })
  await mount(<Planner save={vi.fn()} />)
  await settle(() => buttons('获取提案')[0]?.disabled === false)
  await click('获取提案')
  expect(document.querySelector('[role=alertdialog]')?.textContent).toContain(
    '0 份素材',
  )
  await click('取消')
  expect(request).not.toHaveBeenCalled()
  await click('Alternate')
  await click('获取提案')
  await click('调用一次')
  await settle(() => buttons('预览剪辑').length > 0)
  expect(request).toHaveBeenCalledTimes(1)
  expect(request).toHaveBeenCalledWith(
    space.pid,
    'plan',
    {
      revision_id: rev.id,
      model_id: model.id,
      goal: 'Make a shot',
      language: 'zh',
      assets: [alternate.id],
      clip_id: null,
      confirm_one_call: true,
    },
    expect.stringMatching(/^[0-9a-f]{32}$/),
  )
  expect(desk.getState().trial).toBeNull()
  await click('预览剪辑')
  expect(desk.getState().trial?.edit.document.clips).toHaveLength(3)
  expect(desk.getState().doc).toBe(documentA)
  expect(request).toHaveBeenCalledTimes(1)
})
it('keeps a new export alive if a list update brings its stop button under the pointer', async () => {
  const job: Receipt = {
    ...receipt,
    kind: 'package',
    state: 'queued',
    items: [],
  }
  vi.mocked(jobs.list).mockResolvedValue([job])
  const change = vi.spyOn(jobs, 'change').mockImplementation(async () => {
    const cancelled = { ...job, state: 'cancelled' as const }
    vi.mocked(jobs.list).mockResolvedValue([cancelled])
    return cancelled
  })
  await mount(<Activity>{() => null}</Activity>)
  await settle(() => buttons('停止导出').length === 1)
  await click('停止导出')
  expect(document.querySelector('[role=alertdialog]')?.textContent).toContain(
    '工程 ZIP',
  )
  await click('继续导出')
  expect(change).not.toHaveBeenCalled()
  vi.mocked(jobs.list).mockResolvedValue([{ ...job, state: 'running' }])
  await click('刷新任务')
  await settle(() => !!host.textContent?.includes('进行中'))
  await click('停止导出')
  await click('停止导出')
  await settle(() => !!host.textContent?.includes('已取消'))
  expect(change).toHaveBeenCalledOnce()
  expect(change).toHaveBeenCalledWith(
    space.pid,
    expect.objectContaining({ id: job.id }),
    'cancel',
  )
})

it('keeps the same key when a planner response is unconfirmed and prevents a paid resume', async () => {
  const request = vi
    .spyOn(jobs, 'request')
    .mockRejectedValue(new Error('not confirmed'))
  await mount(<Planner save={vi.fn()} />)
  await settle(() => buttons('获取提案')[0]?.disabled === false)
  for (let i = 0; i < 2; i++) {
    await click('获取提案')
    await click('调用一次')
    await settle(() => !!host.querySelector('[role=alert]'))
  }
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[0][3]).toBe(request.mock.calls[1][3])
  await expect(
    jobs.change(space.pid, { ...receipt, state: 'interrupted' }, 'resume'),
  ).rejects.toThrow('paid_retry_forbidden')
})
it('resumes only a server-checkpointed local gait through the original job', async () => {
  const job: Receipt = {
    ...receipt,
    state: 'interrupted',
    items: [],
    clip_id: newId(),
    motion_phase: 'sampling',
    motion: {
      scope: 'action',
      intent: 'locomotion',
      base: '1'.repeat(64),
      patch: null,
    },
  }
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValue({ ...job, state: 'queued', motion_phase: 'waiting' })
  for (const other of [
    { ...job, motion_phase: undefined },
    { ...job, motion: { ...job.motion!, intent: 'sequence' as const } },
    { ...job, clip_id: null },
    { ...job, state: 'running' as const },
  ]) {
    await expect(jobs.change(space.pid, other, 'resume')).rejects.toThrow(
      'paid_retry_forbidden',
    )
  }
  expect(post).not.toHaveBeenCalled()
  const next = await jobs.change(space.pid, job, 'resume')
  expect(next.id).toBe(job.id)
  expect(next.motion_phase).toBe('waiting')
  expect(post).toHaveBeenCalledWith(
    '/v1/creative/projects/' + space.pid + '/jobs/' + job.id + '/resume',
    {},
    expect.anything(),
  )
  expect(post).toHaveBeenCalledTimes(1)
})
it('prevents stale proposals and limits single-use replacements to an eligible source', async () => {
  const target = indexCut(documentA, library).video[1]
  expect(eligible(picture, target)).toBe(false)
  expect(eligible(audio, target)).toBe(false)
  expect(eligible({ ...alternate, kind: 'video' }, target)).toBe(false)
  expect(eligible(alternate, target)).toBe(true)
  const edit = buildProposal(documentA, [card], library, target.clip.id, true)
  expect(edit.document.audio).toBe(documentA.audio)
  expect(edit.document.clips[0]).toBe(documentA.clips[0])
  expect(edit.document.clips[1].frames).toBe(target.clip.frames)
  expect(() =>
    buildProposal(documentA, [card], libraryOf([]), null, false),
  ).toThrow('source_missing')
  await mount(<Proposal initial={[card]} revision={newId()} />)
  expect(buttons('预览剪辑')[0]?.disabled).toBe(true)
  expect(desk.getState().trial).toBeNull()
})
it('requires a successful server preflight before accepting a changed cut', async () => {
  vi.spyOn(creative, 'preview').mockRejectedValue(
    new APIError(412, 'REVISION_CHANGED', 'revision_changed'),
  )
  const doc = buildProposal(documentA, [card], library, null, false).document
  await mount(<TrialBar document={doc} />)
  await settle(() => !!host.querySelector('[role=alert]'))
  expect(buttons('采用')[0].disabled).toBe(true)
  expect(host.textContent).toContain('其他窗口')
})
it('offers a fork after a save conflict without overwriting the new main head', async () => {
  const fork = { ...data.branches[0], id: newId(), title: 'Copy' }
  const copy = { ...rev, id: newId(), branch_id: fork.id }
  vi.spyOn(creative, 'fork').mockResolvedValue(fork)
  vi.spyOn(creative, 'open').mockResolvedValue({
    ...data,
    history: [copy],
    revision: copy,
  })
  const check = vi
    .spyOn(creative, 'preview')
    .mockRejectedValueOnce(
      new APIError(412, 'REVISION_CHANGED', 'revision_changed'),
    )
    .mockResolvedValue({ ...preview, base: copy.id })
  const commit = vi
    .spyOn(creative, 'commit')
    .mockResolvedValue({ ...copy, number: 2 })
  await mount(<SaveVersion close={vi.fn()} />)
  await settle(() => !!buttons('将修改保存为新分支').length)
  expect(commit).not.toHaveBeenCalled()
  await click('将修改保存为新分支')
  await settle(() => commit.mock.calls.length === 1)
  expect(check.mock.calls[1].slice(0, 3)).toEqual([space.pid, fork.id, copy.id])
  expect(commit.mock.calls[0].slice(0, 3)).toEqual([
    space.pid,
    fork.id,
    copy.id,
  ])
  expect(commit.mock.calls[0][4]).toBe(preview.proof)
})
it('generates no picture on opening or cancelling, validates presets and sends only text when confirmed', async () => {
  vi.spyOn(imageArtworks, 'capabilities').mockResolvedValue(null)
  vi.spyOn(modelProvidersAPI, 'models').mockResolvedValue([model])
  vi.spyOn(imageGenerations, 'list').mockResolvedValue({
    items: [],
    next_cursor: null,
  })
  const submit = vi
    .spyOn(imageGenerations, 'submit')
    .mockRejectedValue(new Error('unknown'))
  expect(imagePresets(model, '1280x720').sizes).toContain('1280x720')
  expect(imagePresets(model, '1200x401').sizes).not.toContain('1200x401')
  const board = { ...blank.board, format: 'tall' as const }
  const revision = { ...rev, document: { ...documentA, board } }
  await mount(<Generate />, { ...data, revision })
  await settle(() => !!host.querySelector('textarea'))
  expect(buttons('匹配 1280 × 720')).toHaveLength(1)
  await act(async () => desk.getState().setView('board'))
  expect(buttons('匹配 1280 × 720')).toHaveLength(0)
  await click('匹配 720 × 1280')
  await fill(host.querySelector('textarea')!, 'New visual')
  await settle(() => buttons('生成一张')[0]?.disabled === false)
  await click('生成一张')
  await click('取消')
  expect(submit).not.toHaveBeenCalled()
  for (let i = 0; i < 2; i++) {
    await click('生成一张')
    await click('生成一张')
    await settle(() => !!host.querySelector('[role=alert]'))
  }
  expect(submit).toHaveBeenCalledTimes(2)
  expect(submit.mock.calls[0][0]).toEqual({
    model_id: model.id,
    request_id: expect.any(String),
    image_ids: [],
    mask_file_id: null,
    prompt: 'New visual',
    source: 'studio',
    params: { size: '720x1280' },
  })
  expect(submit.mock.calls[0][0]).toEqual(submit.mock.calls[1][0])
})
it('finds the final shot of a 1,920-shot storyboard and navigates to its exact frame', async () => {
  const cut = appendShots(
    blank,
    Array.from({ length: 1920 }, (_, i) => ({
      title: 'scene-' + i,
      frames: 16,
    })),
  ).document
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(240)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(480)
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(840)
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(840)
  await mount(<Storyboard />, { ...data, revision: { ...rev, document: cut } })
  const count = host.querySelectorAll('article').length
  expect(count).toBeGreaterThan(0)
  expect(count).toBeLessThan(40)
  await fill(host.querySelector('input[type=search]')!, '#1920')
  expect(host.querySelectorAll('article')).toHaveLength(1)
  await fill(host.querySelector('input[type=search]')!, 'scene-1919')
  expect(host.querySelectorAll('article')).toHaveLength(1)
  await click('scene-1919')
  expect(desk.getState().frame).toBe(1919 * 16)
  expect(desk.getState().focus).toBe(cut.clips[1919].id)
  expect(desk.getState().right).toBe('properties')
}, 15000)

it('compares frames in place without changing the cut or making paid requests', async () => {
  await mount(
    <FrameReview
      previousRatio={16 / 9}
      ratio={16 / 9}
      before={<span>Source frame</span>}
      after={<span>New frame</span>}
    />,
  )
  expect(
    host.querySelector('input[type="range"]')?.getAttribute('aria-label'),
  ).toBe('拖动对照')
  const captions = () =>
    [...host.querySelectorAll('.cs-comparison figcaption')].map(
      (caption) => caption.textContent,
    )
  expect(captions()).toEqual(['原版试放'])
  await click('并排')
  expect(captions()).toEqual(['原版', '试放'])
  expect(host.querySelector('.cs-picture .cs-badge')).toBeNull()
  expect(host.textContent).toContain('New frame')
  expect(host.textContent).toContain('Source frame')
  expect(host.querySelector('input[type="range"]')).toBeNull()
  await click('原版')
  expect(captions()).toHaveLength(0)
  expect(host.textContent).not.toContain('New frame')
  await click('试放')
  expect(host.textContent).not.toContain('Source frame')
  expect(desk.getState().doc).toBe(rev.document)
})

it('jumps once per changed frame and gives the visual priority over a matching audio placement', async () => {
  const position = {
    id: documentA.clips[0].id,
    start: 0,
    frames: 72,
    track: 'v1' as const,
    change: 'changed' as const,
    uses: 1,
    before: picture.id,
    after: alternate.id,
  }
  const last = { ...position, id: documentA.clips[1].id, start: 72 }
  await mount(
    <ReviewStops
      value={{
        ...preview,
        impact: {
          ...preview.impact,
          placements: [
            { ...last, id: documentA.audio[0].id, track: 'a1' },
            last,
            position,
            { ...last, id: newId(), change: 'removed', start: 55 },
          ],
        },
      }}
    />,
  )
  await click('下一处改动')
  expect(desk.getState().frame).toBe(72)
  expect(desk.getState().focus).toBe(last.id)
  await click('下一处改动')
  expect(desk.getState().frame).toBe(0)
  await click('上一处改动')
  expect(desk.getState().frame).toBe(72)
})

it('keeps IME composition local and commits a whole caption as one undoable edit', async () => {
  const field = createRef<HTMLTextAreaElement>()
  const done = vi.fn()
  const layer = newLayer('text', { text: 'Title', font: 'sans' })
  await mount(<InlineCaption layer={layer} input={field} finish={done} />)
  const input = field.current!
  const enter = async (isComposing: boolean) =>
    act(async () => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          isComposing,
          bubbles: true,
          cancelable: true,
        }),
      )
    })
  await fill(input, '雾港')
  await enter(true)
  expect(done).not.toHaveBeenCalled()
  expect(desk.getState().past).toHaveLength(0)
  await fill(input, '雾港\nVoyage')
  await enter(false)
  await act(async () => input.blur())
  expect(done).toHaveBeenCalledOnce()
  expect(desk.getState().doc.board.layers[0].text).toBe('雾港\nVoyage')
  expect(desk.getState().past).toHaveLength(1)
  desk.getState().undo()
  expect(desk.getState().doc).toBe(rev.document)
})
it('discards a new caption on Escape and never inserts an empty layer', async () => {
  const field = createRef<HTMLTextAreaElement>()
  const done = vi.fn()
  await mount(
    <InlineCaption
      layer={newLayer('text', { text: 'Title', font: 'sans' })}
      input={field}
      finish={done}
    />,
  )
  const input = field.current!
  await fill(input, '')
  expect(input.getAttribute('aria-invalid')).toBe('true')
  await fill(input, 'Discard')
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )
    input.blur()
  })
  expect(done).toHaveBeenCalledOnce()
  expect(desk.getState().doc.board.layers).toHaveLength(0)
  expect(desk.getState().past).toHaveLength(0)
})

it('only fetches shared branches when advertised, independently of personal collaboration access', async () => {
  vi.spyOn(creative, 'projects').mockResolvedValue([])
  const project = data.project
  const branch = data.branches[0]
  const list = vi
    .spyOn(teams, 'inbox')
    .mockResolvedValue([
      { project, branch, role: 'editor', author: 'A', screening: null },
    ])
  const library = (shared_inbox?: boolean) => (
    <ProjectLibrary
      owner="me"
      caps={{ ...caps, shared_inbox, collaboration: false }}
      enter={vi.fn()}
    />
  )
  await mount(library())
  await mount(library(false))
  expect(list).not.toHaveBeenCalled()
  await mount(library(true))
  await settle(() => !!host.querySelector('.tm-inbox a'))
  expect(list).toHaveBeenCalledOnce()
  expect(host.querySelector('.tm-inbox a')?.getAttribute('href')).toContain(
    '?branch=' + rev.branch_id + '&team=1',
  )
  await mount(library(false))
  expect(host.querySelector('.tm-inbox')).toBeNull()
})

it('snapshots a live FileList before clearing the picker, including consecutive selections', async () => {
  vi.spyOn(creative, 'projects').mockResolvedValue([])
  const upload = vi.spyOn(creative, 'upload')
  await mount(<ProjectLibrary owner="me" caps={caps} enter={vi.fn()} />)
  const picker = host.querySelector<HTMLInputElement>('input[type=file]')!
  const selected: File[] = []
  Object.defineProperties(picker, {
    files: { get: () => selected },
    value: {
      get: () => '',
      set: () => {
        selected.length = 0
      },
    },
  })
  await act(async () => {
    for (const name of ['Frame.png', 'Sound.wav']) {
      selected.push(new File(['local'], name))
      picker.dispatchEvent(new Event('change', { bubbles: true }))
    }
  })
  expect(host.textContent).toContain('Frame.png')
  expect(host.textContent).toContain('Sound.wav')
  expect(upload).not.toHaveBeenCalled()
})

it('downloads the saved portrait from one action without offering an empty cut', async () => {
  const board = { ...blank.board, format: 'tall' as const }
  const revision = { ...rev, document: { ...blank, board } }
  const freeze = vi.spyOn(creative, 'freeze').mockResolvedValue(picture)
  const read = vi
    .spyOn(creative, 'content')
    .mockResolvedValue(new Blob(['png']))
  const link = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {})
  await mount(<Deliver save={vi.fn()} />, { ...data, revision })
  await act(async () => desk.getState().setView('board'))
  expect(host.textContent).toContain('720 × 1280')
  expect(host.textContent).not.toMatch(/帧\/秒|先加入画面/)
  await click('导出 PNG')
  await settle(() => read.mock.calls.length > 0)
  expect(freeze).toHaveBeenCalledWith(space.pid, rev.id, expect.any(String))
  expect(read).toHaveBeenCalledWith(space.pid, picture.id, 'original')
  expect(link).toHaveBeenCalledOnce()
})

it.each([false, true])(
  'imports once and auditions only if focus is unchanged (moved=%s)',
  async (moved) => {
    const source = {
      kind: 'gallery' as const,
      source_id: newId(),
      file_id: newId(),
      name: 'New still',
    }
    const asset = { ...picture, id: newId(), name: source.name, origin: source }
    let finish!: (loaded: Asset) => void
    const request = new Promise<Asset>((resolve) => {
      finish = resolve
    })
    const copy = vi.spyOn(creative, 'copy').mockReturnValue(request)
    await mount(<CopyActions source={source} />)
    await click('导入并试换')
    await settle(() => buttons('导入并试换')[0]?.disabled === true)
    const second = documentA.clips[1].id
    if (moved) await act(async () => desk.getState().move(72, second))
    await act(async () => finish(asset))
    await settle(() => desk.getState().source === asset.id)
    expect(copy).toHaveBeenCalledOnce()
    expect(copy).toHaveBeenCalledWith(
      space.pid,
      source,
      expect.stringMatching(/^[0-9a-f]{32}$/),
    )
    const { trial, doc, focus } = desk.getState()
    expect(doc).toBe(documentA)
    if (moved) {
      expect(trial).toBeNull()
      expect(focus).toBe(second)
    } else {
      expect(trial?.edit.document.audio).toBe(documentA.audio)
      expect(trial?.edit.document.clips[1]).toBe(documentA.clips[1])
      expect(trial?.edit.document.shots[0].takes.at(-1)?.asset_id).toBe(
        asset.id,
      )
    }
  },
)
