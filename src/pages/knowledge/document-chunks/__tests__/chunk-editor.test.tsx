import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { setProductLanguage } from '@/locales/i18n'
import type { SourceLocation } from '@/lib/knowledge/source-location'
import { DocumentChunksPage } from '../../DocumentChunksPage'

vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/hooks/use-preview-resource', () => ({
  usePreviewResource: () => ({ kind: 'idle', fileType: 'pdf' }),
}))
vi.mock('@/hooks/use-knowledge-request', async (original) => ({
  ...(await original<object>()),
  useFetchKnowledgeDetail: () => ({ knowledgeBase: { id: 'kb', name: 'KB' } }),
}))
vi.mock('@/components/knowledge/document-preview', () => ({
  DocumentPreview: ({ location }: { location?: SourceLocation }) => (
    <output data-testid="source-view">{location?.key ?? 'none'}</output>
  ),
}))

vi.setConfig({ testTimeout: 30_000 })

let pages: Record<number, string[]>
let root: Root
let container: HTMLDivElement
let client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
let contents: Record<string, string>
let width: number
let resize: (next: number) => void
let setChunk: ReturnType<typeof vi.spyOn>

function response({ page = 1, id, keywords }: Record<string, unknown>) {
  const ids = id ? [id as string] : (pages[page as number] ?? [])
  return {
    doc: { id: 'doc', kb_id: 'kb', name: 'report.pdf', status: '1', run: '3' },
    total: 21,
    chunks: ids.map((chunk_id) => ({
      chunk_id,
      doc_id: 'doc',
      docnm_kwd: 'report.pdf',
      img_id: '',
      positions: [],
      available_int: 1,
      content_with_weight: keywords
        ? `<em>${contents[chunk_id]}</em>`
        : contents[chunk_id],
      question_kwd: [],
      important_kwd: [],
    })),
  } as unknown as Awaited<ReturnType<typeof knowledgeAPI.document.listChunks>>
}

async function until(check: () => void) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5))
      })
      check()
    },
    { timeout: 8000 },
  )
}
const button = (name: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll('button')].find(
    (item) =>
      !item.closest('[aria-hidden="true"]') &&
      (item.getAttribute('aria-label') ?? item.textContent) === name,
  )
const row = (id: string) =>
  document.querySelector<HTMLElement>(`article[data-chunk-id="${id}"]`)!
const editor = () => document.querySelector<HTMLTextAreaElement>('textarea')
const dock = () =>
  document.querySelector('[data-slot="chunk-edit-dock"]:not([aria-hidden])')
const sheet = () => document.querySelector('[role="dialog"]')
const confirmation = () => document.querySelector('[role="alertdialog"]')
const source = () =>
  document.querySelector('[data-testid="source-view"]')?.textContent
const press = (name: string, scope?: ParentNode) =>
  act(async () => {
    const target = button(name, scope)!
    target.focus()
    target.click()
  })
const type = (value: string) =>
  act(async () => {
    const field = editor()!
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
const key = (name: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    )
  })

async function openPage(at: number) {
  width = at
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await until(() => expect(row('b')).toBeTruthy())
}
const startEdit = async (id: string) => {
  await press('Edit chunk', row(id))
  await until(() => expect(editor()?.value).toBe(contents[id]))
}

beforeEach(async () => {
  pages = { 1: ['a', 'b'], 2: ['c'] }
  await setProductLanguage('en-US')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const observers = new Set<() => void>()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private notify: () => void = () => undefined
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) {
        this.notify = () =>
          this.callback(
            [
              {
                target,
                contentRect: { width, height: 800 },
                borderBoxSize: [{ inlineSize: width, blockSize: 800 }],
              } as unknown as ResizeObserverEntry,
            ],
            this as unknown as ResizeObserver,
          )
        observers.add(this.notify)
        this.notify()
      }
      unobserve() {}
      disconnect() {
        observers.delete(this.notify)
      }
    },
  )
  resize = (next) => {
    width = next
    observers.forEach((notify) => notify())
  }
  contents = { a: 'alpha text', b: 'beta text', c: 'gamma text' }
  vi.spyOn(knowledgeAPI.document, 'listChunks').mockImplementation(
    async (query) => response(query),
  )
  setChunk = vi
    .spyOn(knowledgeAPI.document, 'setChunk')
    .mockImplementation(async ({ chunk_id, content_with_weight }) => {
      contents[chunk_id] = content_with_weight as string
      return true
    })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  router = createMemoryRouter(
    [
      {
        path: '/knowledge/:id/documents/:docId/chunks',
        element: <DocumentChunksPage />,
      },
      { path: '*', element: <p>elsewhere</p> },
    ],
    { initialEntries: ['/knowledge/kb/documents/doc/chunks'] },
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('docks over the list beside the source and gives the keyboard back to the row', async () => {
  await openPage(1400)
  await startEdit('b')

  expect(dock()).toBeTruthy()
  expect(sheet()).toBeNull()
  expect(source()).toBe('b')
  expect(dock()!.textContent).toContain('#2')
  expect(document.activeElement).toBe(editor())
  expect(row('a').closest('[inert]')).toBeTruthy()

  // The source may go; what is being typed stays where it is.
  await type('beta, corrected')
  const field = editor()
  await press('Close side panel')
  expect(source()).toBeUndefined()
  expect(editor()).toBe(field)
  await type('beta text')

  await act(async () => editor()!.focus())
  await key('Escape')
  await until(() => expect(dock()).toBeNull())
  expect(row('a').closest('[inert]')).toBeNull()
  expect(document.activeElement).toBe(button('Edit chunk', row('b')))
})

it('opens a sheet where the source has no room beside the chunks', async () => {
  await openPage(700)
  await startEdit('a')
  expect(dock()).toBeNull()
  expect(sheet()?.contains(editor())).toBe(true)
  expect(document.activeElement).toBe(editor())
})

it('keeps the draft when a docked editor has to become a sheet', async () => {
  await openPage(1400)
  await startEdit('a')
  await type('half a thought')
  await act(async () => resize(700))
  await until(() => expect(sheet()?.contains(editor())).toBe(true))
  expect(editor()!.value).toBe('half a thought')
  expect(confirmation()).toBeNull()
})

it.each([
  ['Escape', () => key('Escape')],
  ['Cancel', () => press('Cancel')],
  ['the close button', () => press('Close editor')],
  ['the next chunk', () => press('Next chunk')],
])('asks before %s drops an edit', async (_, leave) => {
  await openPage(1400)
  await startEdit('a')
  await type('changed')
  expect(dock()!.textContent).toContain('Unsaved changes')

  await leave()
  await until(() => expect(confirmation()).toBeTruthy())
  expect(confirmation()!.textContent).toContain('#1')
  await press('Keep editing')
  await until(() => expect(confirmation()).toBeNull())
  expect(editor()!.value).toBe('changed')

  await act(async () => editor()!.focus())
  await leave()
  await until(() => expect(confirmation()).toBeTruthy())
  await press('Discard')
  await until(() => expect(editor()?.value).not.toBe('changed'))
  expect(setChunk).not.toHaveBeenCalled()
})

it('keeps listening to the keyboard after a keyword was typed or removed', async () => {
  await openPage(1400)
  await startEdit('a')
  await press('Add')
  await key('Escape')
  expect(document.activeElement).toBe(button('Add'))
  expect(editor()).toBeTruthy()

  // Nothing holds the focus, as after a click beside the fields.
  await type('changed')
  await act(async () => (document.activeElement as HTMLElement).blur())
  expect(document.activeElement).toBe(document.body)
  await key('Escape')
  await until(() => expect(confirmation()).toBeTruthy())
  await press('Keep editing')
  await until(() => expect(confirmation()).toBeNull())

  await act(async () => (document.activeElement as HTMLElement).blur())
  await key('Enter', { ctrlKey: true })
  await until(() => expect(setChunk).toHaveBeenCalledOnce())
})

it('asks before a sheet closes over an edit, and not without one', async () => {
  await openPage(700)
  await startEdit('a')
  await type('changed')
  await act(async () => editor()!.focus())
  await key('Escape')
  await until(() => expect(confirmation()).toBeTruthy())
  await press('Keep editing')
  await until(() => expect(confirmation()).toBeNull())
  expect(editor()!.value).toBe('changed')

  await type('alpha text')
  await act(async () => editor()!.focus())
  await key('Escape')
  await until(() => expect(editor()).toBeNull())
  expect(confirmation()).toBeNull()
})

it('holds navigation while a chunk has unsaved edits', async () => {
  await openPage(1400)
  await startEdit('a')
  await type('changed')
  await act(async () => router.navigate('/elsewhere'))
  await until(() => expect(confirmation()).toBeTruthy())
  await press('Discard')
  await until(() => expect(container.textContent).toBe('elsewhere'))
})

/** The document was parsed again: `b` left the first page, or altogether. */
const parseAgain = async (answer: () => ReturnType<typeof response>) => {
  vi.mocked(knowledgeAPI.document.listChunks).mockImplementation(
    async ({ id }) => {
      if (id) return answer()
      const result = response({ page: 1 })
      return { ...result, chunks: result.chunks.slice(0, 1), total: 1 }
    },
  )
  await act(async () => client.invalidateQueries())
  await until(() => expect(row('b')).toBeNull())
}
const refuse = () => {
  throw new APIError(200, '102', 'Chunk not found!')
}

it('closes the editor of a chunk that has left the document unedited', async () => {
  await openPage(1400)
  await startEdit('b')
  await parseAgain(refuse)
  await until(() => expect(dock()).toBeNull())
  expect(confirmation()).toBeNull()
})

it('keeps what was typed when its chunk has left the document', async () => {
  const writeText = vi.fn(async () => undefined)
  vi.stubGlobal('isSecureContext', true)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  })
  await openPage(1400)
  await startEdit('b')
  await type('changed')
  expect(button('Save')!.disabled).toBe(false)
  await parseAgain(refuse)
  await until(() =>
    expect(dock()!.querySelector('[role=alert]')?.textContent).toContain(
      'no longer exists',
    ),
  )
  expect(editor()!.value).toBe('changed')
  expect(button('Save')!.disabled).toBe(true)
  await key('Enter', { ctrlKey: true })
  expect(setChunk).not.toHaveBeenCalled()
  await press('Copy text')
  expect(writeText).toHaveBeenCalledWith('changed')

  // It is still asked before it is given up.
  await press('Close editor')
  await until(() => expect(confirmation()).toBeTruthy())
  await press('Discard', confirmation()!)
  await until(() => expect(dock()).toBeNull())
})

it('goes on with a chunk that only moved to another page', async () => {
  await openPage(1400)
  await startEdit('b')
  await type('changed')
  await parseAgain(() => response({ id: 'b' }))
  expect(editor()!.value).toBe('changed')
  expect(dock()!.querySelector('[role=alert]')).toBeNull()
  await press('Save')
  await until(() => expect(dock()).toBeNull())
  expect(setChunk).toHaveBeenCalledWith(
    expect.objectContaining({ chunk_id: 'b', content_with_weight: 'changed' }),
  )
})

it('saves with Ctrl+Enter, with a keyword that was still being typed', async () => {
  await openPage(1400)
  await startEdit('a')
  // Nothing changed, nothing to send.
  await key('Enter', { ctrlKey: true })
  await until(() => expect(button('Save')!.disabled).toBe(true))

  await type('alpha, corrected')
  await press('Add')
  const keyword = document.activeElement as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(keyword, '发票')
    keyword.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await key('Enter', { ctrlKey: true, isComposing: true })
  expect(setChunk).not.toHaveBeenCalled()
  await key('Enter', { ctrlKey: true })
  await until(() => expect(dock()).toBeNull())
  expect(setChunk).toHaveBeenCalledOnce()
  expect(setChunk).toHaveBeenCalledWith(
    expect.objectContaining({
      chunk_id: 'a',
      content_with_weight: 'alpha, corrected',
      important_kwd: ['发票'],
    }),
  )
})

it('saves and goes on with the next chunk, over the end of the page', async () => {
  await openPage(1400)
  await startEdit('a')
  await type('alpha 2')
  await press('Save and next')
  await until(() => expect(editor()?.value).toBe('beta text'))
  expect(source()).toBe('b')
  expect(document.activeElement).toBe(editor())

  await type('beta 2')
  await press('Save and next')
  await until(() => expect(editor()?.value).toBe('gamma text'))
  expect(dock()!.textContent).toContain('#21')
  expect(button('Next chunk')!.disabled).toBe(true)
  expect(contents).toMatchObject({ a: 'alpha 2', b: 'beta 2' })
  expect(confirmation()).toBeNull()

  await press('Previous chunk')
  await until(() => expect(editor()?.value).toBe('beta 2'))
})

it('stays on the chunk when it cannot be saved', async () => {
  setChunk.mockRejectedValueOnce(new Error('offline'))
  await openPage(1400)
  await startEdit('a')
  await type('alpha 2')
  await press('Save and next')
  await until(() => expect(button('Save')!.disabled).toBe(false))
  expect(editor()!.value).toBe('alpha 2')
  expect(source()).toBe('a')
})

it('stays on the chunk when the next page cannot be read', async () => {
  await openPage(1400)
  await startEdit('b')
  vi.mocked(knowledgeAPI.document.listChunks).mockRejectedValueOnce(
    new Error('offline'),
  )
  await press('Next chunk')
  await until(() => expect(button('Next chunk')!.disabled).toBe(false))
  expect(editor()!.value).toBe('beta text')
  expect(row('b')).toBeTruthy()
})

async function searchFor(value: string) {
  const search = document.querySelector<HTMLInputElement>(
    'input[type="search"], input[type="text"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search, value)
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await until(() => expect(row('a').querySelector('em')).toBeTruthy())
}

it('reads the original of the next search result before it is edited', async () => {
  await openPage(1400)
  await searchFor('text')
  await startEdit('a')
  await type('no longer a match')
  await press('Save and next')
  await until(() => expect(editor()?.value).toBe('beta text'))
  await type('beta 2')
  await press('Save and next')
  await until(() => expect(editor()?.value).toBe('gamma text'))
  await until(() => expect(row('c')).toBeTruthy())
  expect(dock()).toBeTruthy()
})

it('skips no search result when the saved one leaves the page', async () => {
  // Twenty a page, as the server cuts them: what follows moves up.
  const ids = [...Array(18).keys()].map((index) => `row-${index}`)
  for (const id of ids) contents[id] = `${id} text`
  contents = { a: contents.a, ...contents, d: 'delta text' }
  vi.mocked(knowledgeAPI.document.listChunks).mockImplementation(
    async ({ page = 1, size = 20, id, keywords }) => {
      const found = ['a', ...ids, 'b', 'c', 'd'].filter(
        (each) =>
          id === each || (!id && contents[each].includes(keywords ?? '')),
      )
      pages[page] = found.slice((page - 1) * size, page * size)
      return { ...response({ page, id, keywords }), total: found.length }
    },
  )
  await openPage(1400)
  await searchFor('text')
  await startEdit('b')
  await type('no longer a match')
  await press('Save and next')
  await until(() => expect(editor()?.value).toBe('gamma text'))
  expect(dock()!.textContent).toContain('#20')
  await press('Next chunk')
  await until(() => expect(editor()?.value).toBe('delta text'))
  expect(dock()!.textContent).toContain('#21')
})

it('previews a table as the list shows it and counts its text', async () => {
  contents.a = '<table><tr><td>Total</td></tr></table>'
  await openPage(1400)
  await startEdit('a')
  expect(dock()!.textContent).toContain('5 characters')
  await press('Preview')
  const preview = dock()!.querySelector('[data-slot="chunk-content"]')!
  expect(preview.querySelector('td')?.textContent).toBe('Total')
})
