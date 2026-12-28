import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { TenantModel } from '@/api/llm-provider-types'
import { videos, type VideoJob } from '@/api/videos'
import { conversationAPI } from '@/api/conversation'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/types/api'
import { keptFilm } from '../film-draft'
import { videoRatio } from '../video-ratio'
import { VideosPage } from '../videos-page'

const broken = 'd'.repeat(32)
vi.mock('@/hooks/use-document-image', () => ({
  useDocumentImageEpoch: () => 'fixture',
  useDocumentImage: (source: { fileId: string } | null) => ({
    objectUrl:
      source && source.fileId !== broken ? 'blob:' + source.fileId : null,
    error: source?.fileId === broken ? new Error('gone') : undefined,
  }),
}))
vi.mock('@/components/layout/workbench-header', () => ({
  WorkbenchHeaderSlot: () => null,
  useWorkbenchHeader: () => ({}),
}))
vi.mock('../video-viewer', () => ({
  VideoViewer: ({ children }: { children: React.ReactNode }) => children,
}))
vi.mock('@/components/ui/modal-primitives', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/ui/modal-primitives')
  >()),
  ModalTrigger: (props: React.ComponentPropsWithoutRef<'button'>) => (
    <button type="button" {...props} />
  ),
}))

const kling = 'a'.repeat(32)
const seedance = 'b'.repeat(32)
const frame = 'c'.repeat(32)
const models = [
  { id: kling, name: 'kling-4.0', provider_name: 'Kling' },
  {
    id: seedance,
    name: 'doubao-seedance-2-5-260628',
    provider_name: 'VolcEngine',
  },
].map(
  (model) =>
    ({
      ...model,
      instance_name: 'primary',
      effective_status: 'active',
      model_types: ['video_generation'],
    }) as unknown as TenantModel,
)
const NOW = 1_798_100_000
const job = (n: number, extra: Partial<VideoJob> = {}): VideoJob => ({
  id: String(n).repeat(32),
  object: 'video',
  request_id: 'request-' + n,
  model_id: kling,
  frame_id: null,
  prompt: 'film ' + n,
  seconds: 10,
  size: '720x1280',
  model: 'kling-4.0',
  provider: 'Kling',
  created_at: NOW - 100 * n,
  updated_at: NOW,
  status: 'succeeded',
  error_code: null,
  bytes: 64,
  total_tokens: null,
  cost_usd: null,
  ...extra,
})

let root: Root, host: HTMLDivElement, client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
const tiles = () => [...host.querySelectorAll<HTMLElement>('.video-tile')]
const prompt = () => host.querySelector<HTMLTextAreaElement>('#video-prompt')!
const button = (scope: Element, name: string) =>
  [...scope.querySelectorAll('button')].find(
    (node) => (node.getAttribute('aria-label') ?? node.textContent) === name,
  )!
const submit = () => host.querySelector<HTMLButtonElement>('[type=submit]')!
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(prompt(), value)
    prompt().dispatchEvent(new Event('input', { bubbles: true }))
  })
const go = (to: string | number) =>
  act(async () => {
    await (typeof to === 'number' ? router.navigate(to) : router.navigate(to))
  })
/** Comes back from another page, once the model list is there again. */
async function visit(to: string | number) {
  await go(to)
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(host.querySelector('#video-model')).toBeTruthy()
  })
}
/** Answers the upload of a frame when it is called. */
function holdUpload() {
  let answer!: (value: unknown) => void
  vi.spyOn(conversationAPI, 'uploadInfo').mockReturnValue(
    new Promise((resolve) => (answer = resolve as typeof answer)),
  )
  return (id: string) => act(async () => answer({ id }))
}
function chooseFrame() {
  const input = host.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(input, 'files', {
    value: [new File(['frame'], 'frame.png', { type: 'image/png' })],
  })
  return act(async () =>
    input.dispatchEvent(new Event('change', { bubbles: true })),
  )
}
async function mount(items: VideoJob[]) {
  vi.spyOn(modelProvidersAPI, 'models').mockResolvedValue(models)
  vi.spyOn(videos, 'list').mockResolvedValue({ items, next_cursor: null })
  vi.spyOn(videos, 'submit').mockImplementation(async (body) =>
    job(9, { ...body, status: 'queued', bytes: null }),
  )
  router = createMemoryRouter(
    [
      { path: '/videos', element: <VideosPage /> },
      { path: '/images', element: <div /> },
    ],
    { initialEntries: ['/videos'] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(tiles()).toHaveLength(items.length)
    expect(host.querySelector('#video-model')).toBeTruthy()
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(Date, 'now').mockReturnValue(NOW * 1000)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  router?.dispose()
  keptFilm.clear()
  client.clear()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('takes the shape of a Kling film from its first frame, within its limits', () => {
  const film = { provider: 'Kling', frame_id: frame, size: '1280x720' } as const
  expect(videoRatio(film)).toBeCloseTo(16 / 9)
  expect(videoRatio(film, 0.75)).toBe(0.75)
  expect(videoRatio(film, 9)).toBe(2.5)
  expect(videoRatio({ ...film, frame_id: null }, 0.75)).toBeCloseTo(16 / 9)
  expect(videoRatio({ ...film, provider: 'VolcEngine' }, 0.75)).toBeCloseTo(
    16 / 9,
  )
})

it('shows the first frame, or the prompt when there is none or it is gone', async () => {
  await mount([
    job(1, { frame_id: frame, size: '1280x720' }),
    job(2),
    job(3, { frame_id: broken }),
  ])
  const [framed, plain, lost] = tiles()
  const picture = framed.querySelector<HTMLImageElement>('.video-cover img')!
  expect(picture.src).toBe('blob:' + frame)
  Object.defineProperties(picture, {
    naturalWidth: { value: 600 },
    naturalHeight: { value: 800 },
  })
  await act(async () => picture.dispatchEvent(new Event('load')))
  expect(framed.style.getPropertyValue('--ratio')).toBe('0.75')
  expect(framed.dataset.upright).toBe('true')
  expect(picture.dataset.focusing).toBe('false')
  expect(plain.querySelector('.video-card')?.textContent).toBe('film 2')
  expect(lost.querySelector('.video-card')?.textContent).toBe('film 3')
  expect(button(plain, '播放 · film 2 · 10 秒')).toBeTruthy()
})

it('keeps the wording of every state and shows only the time waited', async () => {
  await mount([
    job(1, { status: 'running', bytes: null }),
    job(2, { status: 'copy_failed', bytes: null }),
    job(3, { status: 'unknown', bytes: null }),
    job(4, { status: 'failed', bytes: null, error_code: 'provider_quota' }),
    job(5, {
      status: 'queued',
      bytes: null,
      provider: 'VolcEngine',
      error_code: 'video_poll_failed',
    }),
  ])
  const [running, stuck, unknown, failed, queued] = tiles()
  expect(running.querySelector('output')?.textContent).toBe('正在生成…')
  expect(running.querySelector('[role=timer]')?.textContent).toBe('1:40')
  expect(running.textContent).not.toContain('%')
  expect(button(running, '删除')).toBeUndefined()
  expect(stuck.textContent).toContain(
    '转存失败，后台会自动重试。请勿重新提交。',
  )
  expect(unknown.textContent).toContain(
    '服务商未确认结果，可能已计费。请先核对用量。',
  )
  expect(failed.textContent).toContain('额度不足')
  expect(queued.textContent).toContain('状态查询暂时失败，将自动重试。')
  expect(button(queued, '尝试取消')).toBeTruthy()
  // Only a finished film opens.
  expect(host.querySelectorAll('button.video-cover')).toHaveLength(0)
})

it('brings the first frame into focus when a film the page waited for is done', async () => {
  const film = job(1, { status: 'running', bytes: null, frame_id: frame })
  await mount([film, job(2, { frame_id: frame })])
  const picture = (at: number) =>
    tiles()[at].querySelector<HTMLImageElement>('.video-cover img')!
  expect(picture(0).dataset.forming).toBe('true')
  vi.mocked(videos.list).mockResolvedValue({
    items: [{ ...film, status: 'succeeded', bytes: 64 }, job(2)],
    next_cursor: null,
  })
  await act(async () => button(host, '刷新').click())
  await vi.waitFor(() => expect(host.querySelector('.media-sheen')).toBeNull())
  expect(picture(0).dataset).toMatchObject({
    forming: 'false',
    focusing: 'true',
  })
})

it('fills the form with a film without submitting, and can go back', async () => {
  await mount([job(1), job(2, { status: 'running', bytes: null })])
  await type('my own idea')
  await act(async () => {
    button(tiles()[0], '复用设置').click()
    await new Promise((resolve) => requestAnimationFrame(resolve))
  })
  expect(prompt().value).toBe('film 1')
  expect(document.activeElement).toBe(prompt())
  expect(host.querySelector('#video-duration')?.textContent).toContain('10 秒')
  expect(host.querySelector('#video-size')?.textContent).toContain('竖屏')
  expect(submit().disabled).toBe(false)

  // Touching up the settings does not give up the draft they replaced.
  await type('film 1, slower')
  await act(async () => button(host, '恢复上一份草稿').click())
  expect(prompt().value).toBe('my own idea')

  // The settings of a film still being made cannot be bought twice.
  await act(async () => button(tiles()[1], '复用设置').click())
  expect(prompt().value).toBe('film 2')
  expect(submit().disabled).toBe(true)
  expect(videos.submit).not.toHaveBeenCalled()
})

it('finds the film as it was left, and starts over for a frame that was brought along', async () => {
  await mount([job(1)])
  await act(async () => button(tiles()[0], '复用设置').click())
  await type('a storm over the bay')
  await go('/images')
  expect(prompt()).toBeNull()
  await visit(-1)
  expect(prompt().value).toBe('a storm over the bay')
  expect(host.querySelector('#video-duration')?.textContent).toContain('10 秒')
  expect(host.querySelector('#video-size')?.textContent).toContain('竖屏')

  await go('/images')
  await visit('/videos?frame=' + frame)
  expect(prompt().value).toBe('')
  expect(host.querySelector('form img')?.getAttribute('src')).toBe(
    'blob:' + frame,
  )
  expect(button(host, '恢复上一份草稿')).toBeTruthy()
  // Another frame instead of an untouched one still offers what was written.
  await go('/images')
  await visit('/videos?frame=' + broken)
  await type('the bay at dawn')
  await go('/images')
  // Back at an address that brought a frame is not another arrival.
  await visit(-1)
  expect(prompt().value).toBe('the bay at dawn')
  await act(async () => button(host, '恢复上一份草稿').click())
  expect(prompt().value).toBe('a storm over the bay')
  // The two changed places: what was written for the frame is not lost.
  await act(async () => button(host, '恢复上一份草稿').click())
  expect(prompt().value).toBe('the bay at dawn')
  for (const storage of [localStorage, sessionStorage])
    expect(JSON.stringify({ ...storage })).not.toMatch(/the bay|storm/)
})

it('goes on with an upload and a submission while the page is away', async () => {
  await mount([])
  const uploaded = holdUpload()
  await type('a storm over the bay')
  await chooseFrame()
  await go('/images')
  await visit(-1)
  expect(button(host, '上传首帧').getAttribute('aria-busy')).toBe('true')
  await go('/images')
  await uploaded(frame)
  await visit(-1)
  expect(host.querySelector('form img')?.getAttribute('src')).toBe(
    'blob:' + frame,
  )

  let refuse!: (reason: unknown) => void
  vi.mocked(videos.submit).mockReturnValueOnce(
    new Promise((_, reject) => (refuse = reject)),
  )
  await act(async () => submit().click())
  await go('/images')
  await visit(-1)
  // One request is under way, so there is no second one to send.
  expect(submit().disabled).toBe(true)
  await go('/images')
  await act(async () => refuse(new Error('offline')))
  await visit(-1)
  expect(host.querySelector('form [role=alert]')?.textContent).toBeTruthy()
  await act(async () => submit().click())
  const [first, second] = vi.mocked(videos.submit).mock.calls
  expect(second[0]).toEqual(first[0])
  expect(second[0]).toMatchObject({
    prompt: 'a storm over the bay',
    frame_id: frame,
  })
})

it('brings back a frame that was still being uploaded when another one arrived', async () => {
  await mount([])
  const uploaded = holdUpload()
  await type('a storm over the bay')
  await chooseFrame()
  await go('/images')
  await visit('/videos?frame=' + broken)
  await uploaded(frame)
  await act(async () => button(host, '恢复上一份草稿').click())
  expect(prompt().value).toBe('a storm over the bay')
  expect(host.querySelector('form img')?.getAttribute('src')).toBe(
    'blob:' + frame,
  )
})

it('goes on with a frame in a draft that is brought back before it has arrived', async () => {
  await mount([])
  const uploaded = holdUpload()
  await type('a storm over the bay')
  await chooseFrame()
  await go('/images')
  await visit('/videos?frame=' + broken)
  await act(async () => button(host, '恢复上一份草稿').click())
  expect(prompt().value).toBe('a storm over the bay')
  expect(button(host, '上传首帧').getAttribute('aria-busy')).toBe('true')
  expect(submit().disabled).toBe(true)
  await uploaded(frame)
  expect(host.querySelector('form img')?.getAttribute('src')).toBe(
    'blob:' + frame,
  )
  expect(button(host, '上传首帧').getAttribute('aria-busy')).not.toBe('true')
  expect(submit().disabled).toBe(false)
})

it('finds the frame of a draft from two pictures ago', async () => {
  await mount([])
  const uploaded = holdUpload()
  await type('a storm over the bay')
  await chooseFrame()
  await go('/images')
  await visit('/videos?frame=' + broken)
  await go('/images')
  await visit('/videos?frame=' + 'e'.repeat(32))
  await uploaded(frame)
  await act(async () => button(host, '恢复上一份草稿').click())
  expect(prompt().value).toBe('a storm over the bay')
  expect(host.querySelector('form img')?.getAttribute('src')).toBe(
    'blob:' + frame,
  )
})

it('says so when the frame of a draft that was brought back does not arrive', async () => {
  await mount([])
  const uploaded = holdUpload()
  await chooseFrame()
  await go('/images')
  await visit('/videos?frame=' + frame)
  // Nothing was written yet, but the frame that was chosen is not given up.
  await act(async () => button(host, '恢复上一份草稿').click())
  expect(host.querySelector('form img')).toBeNull()
  await uploaded('refused')
  expect(host.querySelector('form [role=alert]')?.textContent).toBeTruthy()
})

it('ends the draft with the person or the tenant', async () => {
  const signIn = (id: string, tenant_id = 't') =>
    act(async () =>
      useAuthStore.setState({ user: { id, tenant_id } as UserInfo }),
    )
  await signIn('a')
  await mount([])
  await type('a storm over the bay')
  await act(async () => useAuthStore.setState({ token: 'renewed' }))
  expect(prompt().value).toBe('a storm over the bay')
  await signIn('a', 'other')
  expect(prompt().value).toBe('')
  await signIn('a')
  expect(prompt().value).toBe('')
  await act(async () => useAuthStore.setState({ user: null, token: null }))
})
