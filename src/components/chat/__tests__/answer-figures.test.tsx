import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { queryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/types/api'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { MessageParts } from '../message-parts'
import { stubChatDOM } from './chat-dom'

vi.mock('@/components/chat/mermaid-diagram', () => ({
  MermaidDiagram: () => null,
}))

const KB = 'a'.repeat(32)
const picture = (n: number): ReferenceChunk => ({
  id: `chunk-${n}`,
  content: 'image',
  document_id: `doc-${n}`,
  document_name: `screen-${n}.png`,
  dataset_id: KB,
  image_id: `${KB}-${n}.png`,
  doc_type: 'image',
})
const references = [1, 2, 3].map(picture)
const onViewReference = vi.fn()
let root: Root
let host: HTMLDivElement
let load: ReturnType<typeof vi.fn<typeof fetch>>

const image = () =>
  new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), {
    headers: { 'Content-Type': 'image/png' },
  })

beforeEach(async () => {
  stubChatDOM()
  let blobs = 0
  URL.createObjectURL = vi.fn(() => `blob:owned-${++blobs}`)
  URL.revokeObjectURL = vi.fn()
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close() {} })),
  )
  load = vi.fn<typeof fetch>(async () => image())
  vi.stubGlobal('fetch', load)
  await setProductLanguage('en-US')
  apiClient.setAuthToken('test-token')
  useAuthStore.setState({
    user: { id: 'owner' } as UserInfo,
    token: 'test-token',
    isAuthenticated: true,
  })
  onViewReference.mockClear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  useAuthStore.setState({ user: null, token: null, isAuthenticated: false })
  apiClient.setAuthToken(null)
  queryClient.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const settle = () =>
  act(async () => {
    await vi.dynamicImportSettled()
    await new Promise((resolve) => setTimeout(resolve, 40))
  })
async function answer(content: string, chunks = references) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <MessageParts
          content={content}
          messageId="answer"
          references={chunks}
          run={{ phase: 'completed' }}
          onViewReference={onViewReference}
        />
      </QueryClientProvider>,
    ),
  )
  await vi.waitFor(async () => {
    await settle()
    expect(host.querySelector('.answer-figures')).not.toBeNull()
  }, 5000)
  await settle()
}
const button = (label: string) =>
  host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!

it('shows pictures where the text cites them and does not repeat them at the end', async () => {
  await answer('Fill in[ID:0][ID:1] in this order.')
  expect(host.querySelectorAll('.answer-figures')).toHaveLength(1)
  const strip = host.querySelector(
    '.markdown-content [aria-label="2 pictures in this answer"] ul',
  )!
  expect(strip.querySelectorAll('li img')).toHaveLength(2)
  expect(load).toHaveBeenCalledTimes(2)
  expect(String(load.mock.calls[0][0])).toContain('/api/v1/documents/images/')
  expect((load.mock.calls[0][1] as RequestInit).headers).toMatchObject({
    Authorization: 'Bearer test-token',
  })
  // The caption names document and citation, and leads to the evidence.
  expect(
    [...strip.querySelectorAll('figcaption')].map((item) => item.textContent),
  ).toEqual(['1screen-1.png', '2screen-2.png'])
  await act(async () =>
    button('View in panel · Citation 2: screen-2.png').click(),
  )
  expect(onViewReference).toHaveBeenCalledExactlyOnceWith(
    references[1],
    references,
    {
      view: 'original',
      cited: [references[0], references[1]],
      messageId: 'answer',
    },
  )
  await act(async () =>
    button('Preview image · Citation 1: screen-1.png').click(),
  )
  expect(document.querySelector('.PhotoView-Slider__Backdrop')).not.toBeNull()
  expect(onViewReference).toHaveBeenCalledTimes(1)
})

it('steps through the pictures in the order of the answer, whichever loads first', async () => {
  const waiting: (() => void)[] = []
  load.mockImplementation(
    () => new Promise((resolve) => waiting.push(() => resolve(image()))),
  )
  await answer('Fill in[ID:0][ID:1][ID:2] in this order.')
  expect(waiting).toHaveLength(3)
  const counter = () =>
    document.querySelector('.PhotoView-Slider__Counter')?.textContent
  for (const index of [2, 0]) {
    waiting[index]()
    await settle()
  }
  await act(async () =>
    button('Preview image · Citation 1: screen-1.png').click(),
  )
  expect(counter()).toBe('1 / 2')
  // One that loads meanwhile can still be reached, and does not move this one.
  waiting[1]()
  await settle()
  expect(counter()).toBe('1 / 3')
  await act(async () =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
  )
  await act(async () =>
    button('Preview image · Citation 2: screen-2.png').click(),
  )
  expect(counter()).toBe('2 / 3')
})

it('shows a single cited picture by itself after the text', async () => {
  await answer('See the screen[ID:2].')
  expect(host.querySelector('.markdown-content .answer-figures')).toBeNull()
  const figures = host.querySelector('.answer-figures')!
  expect(figures.querySelectorAll('img')).toHaveLength(1)
  expect(figures.querySelector('ul')).toBeNull()
  expect(figures.textContent).toBe('3screen-3.png')
})

it('steps through a strip that does not fit, and stops at its ends', async () => {
  // Three pictures of 300px, 310px apart, in a strip of 400px.
  const scroll = { left: 0 }
  const layout = (
    prototype: object,
    name: string,
    read: (element: HTMLElement) => unknown,
  ) =>
    vi
      .spyOn(prototype as HTMLElement, name as never, 'get')
      .mockImplementation(function (this: HTMLElement) {
        return read(this)
      } as never)
  const isStrip = (element: HTMLElement) =>
    element.className?.includes?.('answer-figure-strip')
  layout(HTMLElement.prototype, 'clientWidth', (element) =>
    isStrip(element) ? 400 : 300,
  )
  layout(HTMLElement.prototype, 'scrollWidth', () => 920)
  layout(HTMLElement.prototype, 'scrollLeft', () => scroll.left)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const index = this.parentElement
        ? [...this.parentElement.children].indexOf(this)
        : 0
      return new DOMRect(index * 310, 0, 300, 200)
    },
  )
  const scrollBy = vi.fn()
  HTMLElement.prototype.scrollBy = scrollBy
  await answer('Fill in[ID:0][ID:1][ID:2]')
  const strip = host.querySelector('.answer-figure-strip')!
  const current = () =>
    [...host.querySelectorAll('.answer-figure-dots > span')].findIndex((dot) =>
      dot.hasAttribute('data-current'),
    )
  const previous = button('Previous picture')
  const next = button('Next picture')
  expect(previous.getAttribute('aria-disabled')).toBe('true')
  expect(next.getAttribute('aria-disabled')).toBeNull()
  expect(current()).toBe(0)
  await act(async () => next.click())
  expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ left: 300 })
  scroll.left = 520
  await act(async () => strip.dispatchEvent(new Event('scroll')))
  expect(previous.getAttribute('aria-disabled')).toBeNull()
  expect(next.getAttribute('aria-disabled')).toBe('true')
  expect(current()).toBe(2)
})

it('keeps the caption of a picture that fails, with a way to load it again', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  load.mockImplementation(
    async () =>
      new Response(JSON.stringify({ code: 500, message: 'PRIVATE' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
  )
  const [one, two] = [
    { ...picture(1), reference_index: 4 },
    { ...picture(2), reference_index: 7 },
  ]
  await answer('Fill in[ID:4][ID:7]', [one, two])
  expect(host.querySelector('img')).toBeNull()
  expect(host.textContent).not.toContain('PRIVATE')
  expect(host.querySelector('figcaption')?.textContent).toBe('4screen-1.png')
  load.mockImplementation(async () => image())
  const retry = [...host.querySelectorAll('button')].find(
    (item) => item.textContent === 'Retry image',
  )!
  await act(async () => retry.click())
  await settle()
  expect(host.querySelectorAll('img')).toHaveLength(1)
})
