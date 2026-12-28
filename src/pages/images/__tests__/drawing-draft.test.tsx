import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { conversationAPI } from '@/api/conversation'
import { imageArtworks } from '@/api/image-artworks'
import { imageGenerations, type ImageBatch } from '@/api/image-generations'
import type { TenantModel } from '@/api/llm-provider-types'
import { modelProvidersAPI } from '@/api/llm-providers'
import { keptDrawing } from '@/pages/images/drawing-draft'
import { ImagesPage } from '@/pages/images/images-page'
import { useArtworkEntry } from '@/pages/images/use-artwork-entry'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/types/api'

vi.mock('@/hooks/use-document-image', () => ({
  useDocumentImageEpoch: () => 'fixture',
  useDocumentImage: (source: { fileId: string } | null) => ({
    objectUrl: source ? 'blob:' + source.fileId : undefined,
  }),
}))
vi.mock('@/components/layout/workbench-header', () => ({
  WorkbenchHeaderSlot: () => null,
  useWorkbenchHeader: () => ({}),
}))
vi.mock('@/pages/images/image-model-catalog', () => ({
  ImageModelCatalog: () => null,
}))

const models = ['a', 'b'].map(
  (id) =>
    ({
      id: id.repeat(32),
      name: 'painter-' + id,
      provider_name: 'OpenAI',
      instance_id: id,
      instance_name: 'test',
      effective_status: 'active',
      model_types: ['image_generation'],
      image_generation: {
        parameters: { size: { type: 'string' }, n: { type: 'integer' } },
        per_request: [],
        max_references: 5,
        mask_encoding: 'alpha',
      },
    }) as unknown as TenantModel,
)
const one = '1'.repeat(32)
const two = '2'.repeat(32)
const three = '3'.repeat(32)
const four = '4'.repeat(32)
const done = {
  id: 'c'.repeat(32),
  model_id: models[1].id,
  model_name: 'painter-b',
  provider: 'OpenAI',
  source: 'studio',
  saved: true,
  prompt: 'pair',
  params: { size: '1536x1024', n: 2 },
  image_ids: [],
  mask_file_id: null,
  state: 'succeeded',
  error_code: null,
  created_at: '2026-07-08T13:00:00Z',
  images: [{ id: one, name: 'art.png', size: 75, mime_type: 'image/png' }],
} as unknown as ImageBatch
const drawn: ImageBatch = {
  ...done,
  id: 'd'.repeat(32),
  state: 'running',
  images: [],
}

let client: QueryClient, root: Root, host: HTMLDivElement
let router: ReturnType<typeof createMemoryRouter>
const prompt = () => host.querySelector('textarea')!
const submit = () =>
  host.querySelector<HTMLButtonElement>('form button[type=submit]')!
const pictures = () =>
  [...host.querySelectorAll('fieldset img')].map((node) =>
    node.getAttribute('src')?.slice('blob:'.length),
  )
const button = (name: string) =>
  [...host.querySelectorAll('button')].find(
    (node) =>
      (node.getAttribute('aria-label') ?? node.textContent)?.trim() === name,
  )
const click = (name: string) =>
  act(async () => {
    expect(button(name), name).toBeDefined()
    button(name)!.click()
  })
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(prompt(), value)
    prompt().dispatchEvent(new Event('input', { bubbles: true }))
  })
const settle = () =>
  vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(host.querySelector('#drawing-model')).toBeTruthy()
    expect(host.querySelector('article')).toBeTruthy()
  })
const leave = () => act(() => router.navigate('/home'))
async function visit(to: string | -1) {
  await act(() => (to === -1 ? router.navigate(to) : router.navigate(to)))
  await settle()
}
const paste = (...names: string[]) =>
  act(async () => {
    const event = new Event('paste', { bubbles: true, cancelable: true })
    const files = names.map(
      (name) => new File([name], name, { type: 'image/png' }),
    )
    Object.defineProperty(event, 'clipboardData', { value: { files } })
    prompt().dispatchEvent(event)
  })
/** Answers the uploads one by one. */
function holdUploads() {
  const answers: ((id: string) => Promise<void>)[] = []
  vi.spyOn(conversationAPI, 'uploadInfo').mockImplementation(
    () =>
      new Promise((resolve) => {
        answers.push((id) =>
          act(async () => resolve({ id } as Parameters<typeof resolve>[0])),
        )
      }),
  )
  return answers
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(modelProvidersAPI, 'models').mockResolvedValue(models)
  vi.spyOn(imageGenerations, 'list').mockResolvedValue({
    items: [drawn, done],
    next_cursor: null,
  })
  vi.spyOn(imageGenerations, 'detail').mockResolvedValue(drawn)
  vi.spyOn(imageGenerations, 'submit').mockResolvedValue(done)
  vi.spyOn(imageArtworks, 'capabilities').mockResolvedValue(null)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  router = createMemoryRouter(
    [
      { path: '/images', element: <ImagesPage /> },
      { path: '/home', element: <div /> },
    ],
    { initialEntries: ['/images'] },
  )
  await act(async () =>
    root.render(
      // Mounting twice in development must not count as two arrivals.
      <StrictMode>
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </StrictMode>,
    ),
  )
  await settle()
})
afterEach(async () => {
  await act(async () => root.unmount())
  router.dispose()
  keptDrawing.clear()
  client.clear()
  host.remove()
  useAuthStore.setState({ user: null, token: null })
  apiClient.setAuthToken(null)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('finds words, model, settings and pictures as they were left', async () => {
  await type('my own idea')
  await click('复用设置')
  await click('追加参考')
  await type('a pair of herons')
  const field = prompt()
  // Another visit to the same address is not a reason to build the page again.
  await visit('/images')
  expect(prompt()).toBe(field)

  await leave()
  expect(prompt()).toBeNull()
  await visit('/images')
  expect(prompt()).not.toBe(field)
  expect(prompt().value).toBe('a pair of herons')
  expect(host.querySelector('#drawing-model')?.textContent).toContain(
    'painter-b',
  )
  expect(button('画幅 · 1536x1024')).toBeDefined()
  expect(pictures()).toEqual([one])
  for (const storage of [localStorage, sessionStorage])
    expect(JSON.stringify({ ...storage })).not.toContain('herons')

  await act(async () => submit().click())
  expect(imageGenerations.submit).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      model_id: models[1].id,
      prompt: 'a pair of herons',
      params: done.params,
      image_ids: [one],
    }),
  )
  await leave()
  await visit(-1)
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('my own idea')
  expect(pictures()).toEqual([])
})

it('goes on waiting for a drawing that was being made', async () => {
  expect(host.querySelector('img[src="blob:' + two + '"]')).toBeNull()
  await leave()
  vi.mocked(imageGenerations.detail).mockResolvedValue({
    ...drawn,
    state: 'succeeded',
    images: [{ ...done.images[0], id: two }],
  })
  await visit('/images')
  await vi.waitFor(async () => {
    await settle()
    expect(host.querySelector('img[src="blob:' + two + '"]')).toBeTruthy()
  })
  expect(imageGenerations.submit).not.toHaveBeenCalled()
})

it('starts over once for a picture that was brought along and offers the drawing before it', async () => {
  await type('a pair of herons')
  await visit('/images?reference=' + two)
  expect(prompt().value).toBe('')
  expect(pictures()).toEqual([two])
  // Nothing was done with it, so the next picture does not take its place.
  await leave()
  await visit('/images?reference=' + three)
  expect(pictures()).toEqual([three])
  await type('make it night')
  await leave()
  await visit(-1)
  expect(prompt().value).toBe('make it night')
  // The address without the picture shows the same drawing.
  await visit('/images')
  expect(prompt().value).toBe('make it night')
  expect(pictures()).toEqual([three])
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('a pair of herons')
  expect(pictures()).toEqual([])
  // The two changed places: what was written for the picture is not lost.
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('make it night')
  expect(pictures()).toEqual([three])
})

it('has nothing more to bring back after a drawing nobody worked on', async () => {
  await type('a pair of herons')
  await visit('/images?reference=' + two)
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('a pair of herons')
  expect(button('恢复上一份草稿')).toBeUndefined()
})

it('ends with the person or the tenant, not with a renewed token', async () => {
  const signIn = (id: string, tenant_id = 't') =>
    act(async () =>
      useAuthStore.setState({ user: { id, tenant_id } as UserInfo }),
    )
  await signIn('a')
  await settle()
  await type('a pair of herons')
  await act(async () => useAuthStore.setState({ token: 'renewed' }))
  expect(prompt().value).toBe('a pair of herons')
  await signIn('a', 'other')
  expect(prompt().value).toBe('')
  await leave()
  await signIn('b')
  await signIn('a')
  await visit('/images')
  expect(prompt().value).toBe('')
})

it('attaches pictures that were still being uploaded when the page was left', async () => {
  const answer = holdUploads()
  await paste('a.png', 'b.png')
  await leave()
  await answer[0](two)
  await visit('/images')
  // The second one is on its way: nothing is attached out of order.
  expect(host.querySelector('fieldset')?.textContent).toContain('b.png')
  expect(submit().disabled).toBe(true)
  await leave()
  await answer[1](one)
  await visit('/images')
  expect(pictures()).toEqual([two, one])
  expect(submit().disabled).toBe(false)
})

it('brings back pictures that were still being uploaded when another one arrived', async () => {
  const answer = holdUploads()
  await type('a pair of herons')
  await paste('a.png', 'b.png')
  await visit('/images?reference=' + three)
  await answer[0](two)
  await answer[1](one)
  expect(pictures()).toEqual([three])
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('a pair of herons')
  expect(pictures()).toEqual([two, one])
})

it('goes on with uploads in a draft that is brought back before they are done', async () => {
  const answer = holdUploads()
  await type('a pair of herons')
  await paste('a.png', 'b.png')
  await visit('/images?reference=' + three)
  await answer[0](two)
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('a pair of herons')
  expect(host.querySelector('fieldset')?.textContent).toContain('b.png')
  expect(submit().disabled).toBe(true)
  // Neither leaving nor another picture stops them.
  await visit('/images?reference=' + one)
  await click('恢复上一份草稿')
  await answer[1](four)
  expect(pictures()).toEqual([two, four])
  expect(host.querySelector('fieldset')?.textContent).not.toContain('b.png')
  expect(submit().disabled).toBe(false)
  expect(conversationAPI.uploadInfo).toHaveBeenCalledTimes(2)
})

it('offers a draft again of which there is only a picture that failed to upload', async () => {
  const answer = holdUploads()
  await paste('a.png')
  await visit('/images?reference=' + three)
  await answer[0]('refused')
  await click('恢复上一份草稿')
  expect(pictures()).toEqual([])
  await click('重试')
  await answer[1](two)
  expect(pictures()).toEqual([two])
})

it('sends no more pictures once somebody else has signed in', async () => {
  const answer = holdUploads()
  await paste('a.png', 'b.png')
  await leave()
  await act(async () => {
    apiClient.setAuthToken('next')
    useAuthStore.setState({ user: { id: 'next' } as UserInfo, token: 'next' })
  })
  await answer[0](two)
  expect(conversationAPI.uploadInfo).toHaveBeenCalledOnce()
  await visit('/images')
  expect(host.querySelector('fieldset')).toBeNull()
})

it('leaves nothing of a draft that was brought back to whoever signs in next', async () => {
  const answer = holdUploads()
  await type('a pair of herons')
  await paste('a.png', 'b.png')
  await visit('/images?reference=' + three)
  await click('恢复上一份草稿')
  await leave()
  await act(async () => {
    apiClient.setAuthToken('next')
    useAuthStore.setState({ user: { id: 'next' } as UserInfo, token: 'next' })
  })
  await visit('/images')
  await answer[0](two)
  expect(conversationAPI.uploadInfo).toHaveBeenCalledOnce()
  expect(prompt().value).toBe('')
  expect(host.querySelector('fieldset')).toBeNull()
  expect(button('恢复上一份草稿')).toBeUndefined()
})

it('notes the outcome of a request while the page is away and repeats it under its own id', async () => {
  let refuse!: (reason: unknown) => void
  vi.mocked(imageGenerations.submit).mockReturnValueOnce(
    new Promise((_, reject) => (refuse = reject)),
  )
  await type('a pair of herons')
  await act(async () => submit().click())
  await leave()
  await visit('/images')
  // It is still under way, so there is no second one to send.
  expect(submit().disabled).toBe(true)
  await leave()
  await act(async () => refuse(new Error('offline')))
  await visit('/images?reference=' + two)
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('a pair of herons')
  await act(async () => submit().click())
  const [first, second] = vi.mocked(imageGenerations.submit).mock.calls
  expect(second[0]).toEqual(first[0])
})

it('closes the open work when a navigation ends on the page itself', async () => {
  let entry!: ReturnType<typeof useArtworkEntry>
  function Probe() {
    entry = useArtworkEntry()
    return null
  }
  const own = createMemoryRouter([{ path: '/', element: <Probe /> }])
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={own} />
      </QueryClientProvider>,
    ),
  )
  await act(async () => entry.open({ artwork_id: one }))
  expect(entry.target).toEqual({ artwork_id: one })
  await act(() => own.navigate('/'))
  expect(entry.target).toBeUndefined()
  own.dispose()
})
