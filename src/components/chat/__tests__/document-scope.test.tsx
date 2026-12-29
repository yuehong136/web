import { act, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import {
  DocumentScopeContext,
  MAX_SCOPED_DOCUMENTS,
} from '@/lib/chat/document-scope'
import { setProductLanguage } from '@/locales/i18n'
import { ExploreComposer } from '@/pages/explore/components/explore-composer'
import { useUIStore } from '@/stores/ui'
import type { Document, KnowledgeBase } from '@/types/api'
import { useAskDocument } from '../use-ask-document'
import { QuestionScope } from '../document-scope-chips'

// Which documents a question is limited to is chosen by name, seen in the
// composer before it is sent, and named again under the question.

const doc = (id: string, name: string, kb_id: string, status = '1') =>
  ({ id, name, kb_id, status, run: '3', chunk_num: 8 }) as Document
const LIBRARY: Record<string, Document[]> = {
  contracts: [
    doc('main', 'Master agreement.pdf', 'contracts'),
    doc('second', 'Amendment two.docx', 'contracts'),
    doc('draft', 'Old draft.pdf', 'contracts', '0'),
  ],
  prices: [doc('sheet', 'Price sheet.xlsx', 'prices')],
}
let library: Record<string, Document[] | null>
let root: Root
let host: HTMLDivElement
let client: QueryClient
let seen: { docIds: readonly string[]; text: string }
const change = vi.fn<(docIds: readonly string[]) => void>()

function Chat({
  datasetIds,
  initial,
}: {
  datasetIds: readonly string[]
  initial: readonly string[]
}) {
  const [docIds, setDocIds] = useState(initial)
  const [text, setText] = useState('')
  const composer = useRef<ChatComposerRef>(null)
  const scope = useMemo(
    () =>
      datasetIds.length
        ? {
            datasetIds,
            docIds,
            setDocIds: (next: readonly string[]) => {
              change(next)
              setDocIds(next)
            },
          }
        : null,
    [datasetIds, docIds],
  )
  useEffect(() => {
    seen = { docIds, text }
  }, [docIds, text])
  const ask = useAskDocument(scope, () => composer.current?.focus())
  return (
    <DocumentScopeContext value={scope}>
      <QuestionScope docIds={initial} />
      <button
        type="button"
        data-ask
        onClick={() =>
          ask?.({
            id: 'chunk',
            content: '',
            document_id: 'cited',
            document_name: 'Cited.pdf',
          })
        }
      >
        Ask this document
      </button>
      <ExploreComposer
        inputRef={composer}
        placement="thread"
        value={text}
        onChange={setText}
        onSubmit={() => {}}
        onStop={() => {}}
        isStreaming={false}
        disabled={false}
        canSubmit
        uploads={{
          files: [],
          uploading: false,
          readyCount: 0,
          hasError: false,
          add: () => {},
          remove: () => {},
          retry: () => {},
        }}
        attachmentsOpen={false}
        onAttachmentsOpenChange={() => {}}
        dragging={false}
        internet={false}
        onInternetChange={() => {}}
        internetAvailable={false}
      />
    </DocumentScopeContext>
  )
}

const draft = () => host.querySelector('textarea')!
const popup = () => document.querySelector<HTMLElement>('[role=dialog]')
const rows = () =>
  [...(popup()?.querySelectorAll<HTMLElement>('[role=option]') ?? [])].map(
    (row) => row.querySelector('[title]')?.textContent,
  )
const row = (name: string) =>
  [...popup()!.querySelectorAll<HTMLElement>('[role=option]')].find((option) =>
    option.textContent?.includes(name),
  )!
const chips = () =>
  [...host.querySelectorAll('ul[aria-label="Chosen documents"] li')].map(
    (chip) => chip.querySelector('span:not([data-slot])')?.textContent,
  )
const settle = () =>
  act(async () => {
    await vi.dynamicImportSettled()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const type = async (field: HTMLElement, value: string) => {
  const proto =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  await act(async () => {
    field.focus()
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(field, value)
    ;(field as HTMLInputElement).setSelectionRange(value.length, value.length)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await settle()
}
const press = async (target: HTMLElement, key: string) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
  })
  await act(async () => target.dispatchEvent(event))
  await settle()
  return event
}
const click = async (target: HTMLElement) => {
  await act(async () => target.click())
  await settle()
}
const show = async (
  datasetIds: readonly string[] = ['contracts', 'prices'],
  initial: readonly string[] = [],
) => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Chat datasetIds={datasetIds} initial={initial} />
      </QueryClientProvider>,
    ),
  )
  await settle()
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  library = { ...LIBRARY }
  change.mockReset()
  const read = (id: string) => {
    const docs = library[id]
    if (!docs) throw new Error('No access')
    return docs
  }
  vi.spyOn(knowledgeAPI.document, 'list').mockImplementation(
    async ({ kb_id, keywords = '' }) => {
      const docs = read(kb_id).filter(({ name }) =>
        name.toLowerCase().includes(keywords.toLowerCase()),
      )
      return { docs, total: docs.length }
    },
  )
  vi.spyOn(knowledgeAPI.document, 'listByIds').mockImplementation(
    async (kb_id, ids) => read(kb_id).filter(({ id }) => ids.includes(id)),
  )
  vi.spyOn(knowledgeAPI.knowledgeBase, 'get').mockImplementation(
    async (id: string) => ({ id, name: `Dataset ${id}` }) as KnowledgeBase,
  )
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  useUIStore.setState({ composerShortcut: true })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('takes one document for an @ and leaves the draft as it was', async () => {
  await show()
  await type(draft(), 'Did the notice change? ')
  await type(draft(), 'Did the notice change? @')
  const search = popup()!.querySelector('input')!
  expect(document.activeElement).toBe(search)
  await vi.waitFor(async () => {
    await settle()
    expect(rows()).toEqual([
      'Master agreement.pdf',
      'Amendment two.docx',
      'Old draft.pdf',
      'Price sheet.xlsx',
    ])
  })
  await type(search, 'amend')
  await vi.waitFor(async () => {
    await settle()
    expect(rows()).toEqual(['Amendment two.docx'])
  })
  await press(search, 'Enter')
  expect(popup()).toBeNull()
  expect(seen).toEqual({ docIds: ['second'], text: 'Did the notice change? ' })
  expect(document.activeElement).toBe(draft())
  expect(chips()).toEqual(['Amendment two.docx'])
  expect(host.textContent).toContain('Searches only this document.')
  // Chosen by name, so nothing had to be asked for.
  expect(knowledgeAPI.document.listByIds).not.toHaveBeenCalled()
})

it('never picks a row that does not match what has just been typed', async () => {
  await show()
  await type(draft(), '@')
  const search = popup()!.querySelector('input')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search, 'price')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  // Before the service has answered.
  expect(rows()).toEqual(['Price sheet.xlsx'])
})

it('stays open for several from its button and drops one again', async () => {
  await show()
  await click(host.querySelector('[aria-label="Documents"]')!)
  expect(row('Old draft.pdf').getAttribute('aria-disabled')).toBe('true')
  await click(row('Old draft.pdf'))
  await click(row('Master agreement.pdf'))
  await click(row('Price sheet.xlsx'))
  expect(seen.docIds).toEqual(['main', 'sheet'])
  expect(row('Price sheet.xlsx').getAttribute('aria-selected')).toBe('true')
  await click(row('Price sheet.xlsx'))
  expect(seen.docIds).toEqual(['main'])
  await click(
    [...popup()!.querySelectorAll('button')].find(
      (button) => button.textContent === 'Done',
    )!,
  )
  expect(popup()).toBeNull()
  await click(
    host.querySelector('[aria-label="Stop limiting to Master agreement.pdf"]')!,
  )
  expect(seen.docIds).toEqual([])
  expect(document.activeElement).toBe(draft())
  expect(host.textContent).not.toContain('Searches only')
})

it('offers whatever has chunks and says what is wrong with the others', async () => {
  const file = (name: string, run: string, chunk_num: number) => ({
    ...doc(name, name, 'contracts'),
    run,
    chunk_num,
  })
  library = {
    contracts: [
      file('New.pdf', '0', 0),
      file('Failed.pdf', '4', 0),
      file('Readme.md', '4', 42),
      file('Again.pdf', '1', 5),
      file('Done.pdf', '3', 9),
    ],
  }
  await show(['contracts'])
  await type(draft(), '@')
  const states = [...popup()!.querySelectorAll('[role=option]')].map(
    (option) => [
      option.querySelector('[title]')!.textContent,
      option.querySelector('[title] + span')?.textContent,
      option.getAttribute('aria-disabled') === 'true',
    ],
  )
  expect(states).toEqual([
    ['Readme.md', 'Partly parsed', false],
    ['Again.pdf', 'Parsing', false],
    ['Done.pdf', undefined, false],
    ['New.pdf', 'Nothing to search', true],
    ['Failed.pdf', 'Nothing to search', true],
  ])
  await click(row('Failed.pdf'))
  expect(seen.docIds).toEqual([])
  await click(row('Readme.md'))
  expect(seen.docIds).toEqual(['Readme.md'])
})

it('offers what it can read and says that a dataset is missing', async () => {
  library.prices = null
  await show()
  await click(host.querySelector('[aria-label="Documents"]')!)
  expect(rows()).toHaveLength(3)
  expect(popup()!.textContent).toContain(
    'The documents of 1 dataset did not load',
  )
})

it('asks again when nothing could be read', async () => {
  library = {}
  await show()
  await click(host.querySelector('[aria-label="Documents"]')!)
  const retry = [...popup()!.querySelectorAll('button')].find((button) =>
    button.textContent?.includes('Try again'),
  )!
  library = { ...LIBRARY }
  await click(retry)
  expect(rows()).toHaveLength(4)
})

it('stops at the limit but still drops what is chosen', async () => {
  const many = Array.from({ length: MAX_SCOPED_DOCUMENTS }, (_, index) =>
    doc(`d${index}`, `File ${index}.pdf`, 'contracts'),
  )
  library = { contracts: [...many, doc('extra', 'Extra.pdf', 'contracts')] }
  await show(
    ['contracts'],
    many.map(({ id }) => id),
  )
  await click(host.querySelector('[aria-label^="Documents"]')!)
  expect(row('Extra.pdf').getAttribute('aria-disabled')).toBe('true')
  expect(popup()!.textContent).toContain('You can choose up to 20 documents')
  await click(row('File 3.pdf'))
  expect(seen.docIds).toHaveLength(MAX_SCOPED_DOCUMENTS - 1)
})

it('names the documents of a sent question, deleted ones too', async () => {
  await show(undefined, ['second', 'lost'])
  const asked = () => host.querySelector('[data-question-scope]')!.textContent
  expect(asked()).toBe('Searched only: Amendment two.docx, Deleted document')
  expect(chips()).toEqual(['Amendment two.docx', 'Deleted document'])
})

it('does not call a document deleted that it could not ask for', async () => {
  library.prices = null
  await show(undefined, ['second', 'sheet'])
  expect(host.querySelector('[data-question-scope]')!.textContent).toBe(
    'Searched only 2 documents',
  )
  expect(chips()).toEqual(['Amendment two.docx', 'Unnamed document'])
})

it('limits the next question to a cited document', async () => {
  await show(undefined, ['main'])
  await click(host.querySelector('[data-ask]')!)
  await vi.waitFor(() => expect(document.activeElement).toBe(draft()))
  expect(seen.docIds).toEqual(['cited'])
  expect(chips()).toEqual(['Cited.pdf'])
})

it('opens after Chinese text, which has no spaces, but not in an address', async () => {
  await show()
  for (const text of ['me', 'https://example.test/', 'a.b-'])
    for (const draftText of [text, `${text}@`]) await type(draft(), draftText)
  expect(popup()).toBeNull()
  await type(draft(), '能提前解除吗？')
  await type(draft(), '能提前解除吗？@')
  expect(popup()).not.toBeNull()
  await press(popup()!.querySelector('input')!, 'Enter')
  expect(seen.text).toBe('能提前解除吗？')
})

it('writes a plain @ where nothing can be searched', async () => {
  await show([])
  await type(draft(), '@')
  expect(popup()).toBeNull()
  expect(host.querySelector('[aria-label="Documents"]')).toBeNull()
})

it('goes to the draft with / but only from outside a field', async () => {
  await show()
  const elsewhere = host.querySelector<HTMLElement>('[data-ask]')!
  elsewhere.focus()
  expect((await press(elsewhere, '/')).defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(draft())
  expect((await press(draft(), '/')).defaultPrevented).toBe(false)

  elsewhere.focus()
  act(() => useUIStore.getState().setComposerShortcut(false))
  expect((await press(elsewhere, '/')).defaultPrevented).toBe(false)
  expect(document.activeElement).toBe(elsewhere)
})
