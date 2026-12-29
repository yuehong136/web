import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DocumentPreviewProps } from '@/components/knowledge/document-preview'
import { setProductLanguage } from '@/locales/i18n'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { EvidencePanel, type OriginalView } from '../evidence-panel'
import { stubChatDOM } from './chat-dom'

// The formats and pdf.js have tests of their own; here it matters what the
// reader asks of them.
const preview = vi.hoisted(() => ({
  props: [] as DocumentPreviewProps[],
  documents: [] as (string | undefined)[],
  failure: undefined as string | undefined,
}))
vi.mock('@/components/knowledge/document-preview', () => ({
  DocumentPreview: (props: DocumentPreviewProps) => {
    preview.props.push(props)
    return (
      <div data-preview={props.location?.key}>
        <input aria-label="page" />
      </div>
    )
  },
}))
vi.mock('@/hooks/use-preview-resource', () => ({
  usePreviewResource: ({ docId }: { docId?: string }) => {
    preview.documents.push(docId)
    return preview.failure
      ? { kind: 'error', fileType: 'pdf', category: preview.failure }
      : { kind: 'idle', fileType: 'unknown' }
  },
}))

const chunk = (
  id: string,
  documentId: string,
  positions?: unknown,
): ReferenceChunk => ({
  id,
  content: `Passage of ${id}`,
  document_id: documentId,
  document_name: `${documentId}.pdf`,
  dataset_id: 'kb-1',
  positions: positions as ReferenceChunk['positions'],
})
const chunks = [
  chunk('c1', 'd1', [[3, 60, 500, 100, 115]]),
  chunk('c2', 'd1', [[9, 60, 500, 100, 115]]),
  chunk('c3', 'd2'),
  {
    ...chunk('w1', 'temporary'),
    dataset_id: '',
    document_name: 'A web page',
    url: 'https://example.com/a',
  },
]

let root: Root
let host: HTMLDivElement
const closed = vi.fn()
const asked = vi.fn()

function Panel({
  first = chunks[0],
  view,
}: {
  first?: ReferenceChunk
  view?: OriginalView
}) {
  const [selected, setSelected] = useState(first)
  const [original, setOriginal] = useState(view)
  return (
    <div data-workspace-detail>
      <EvidencePanel
        tab="sources"
        onTabChange={() => undefined}
        reference={{ chunk: selected, references: chunks }}
        original={original}
        onOriginalChange={setOriginal}
        onAskDocument={asked}
        scopeKey="thread"
        onSelectChunk={setSelected}
        onArtifactStateChange={() => undefined}
        onClose={closed}
      />
    </div>
  )
}

const find = (selector: string) => host.querySelector<HTMLElement>(selector)
const act_ = async (run: () => void) =>
  act(async () => {
    run()
    await vi.dynamicImportSettled()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const escape = () =>
  act_(
    () =>
      void document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          cancelable: true,
        }),
      ),
  )
const open = async () => {
  find('[data-open-original]')!.focus()
  await act_(() => find('[data-open-original]')!.click())
  await vi.waitFor(() => expect(find('[data-preview]')).not.toBeNull())
}
const shown = () => preview.props[preview.props.length - 1].location

beforeEach(async () => {
  stubChatDOM()
  await setProductLanguage('zh-CN')
  preview.props = []
  preview.documents = []
  preview.failure = undefined
  closed.mockClear()
  asked.mockClear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

it('opens the original at the cited passage beside the conversation', async () => {
  await act_(() => root.render(<Panel />))
  expect(preview.props).toHaveLength(0)
  await open()
  expect(preview.documents.at(-1)).toBe('d1')
  expect(shown()).toEqual({
    key: 'c1',
    text: 'Passage of c1',
    rects: [{ page: 3, x1: 60, x2: 500, y1: 100, y2: 115 }],
    slide: 3,
  })
  const link = find('.evidence-reader a')!
  expect(link.getAttribute('href')).toBe(
    '/document/d1/preview?name=d1.pdf&chunk=c1&dataset=kb-1',
  )
  expect(link.getAttribute('href')).not.toContain('Passage')
})

it('moves along as the reader pages through the citations', async () => {
  await act_(() => root.render(<Panel />))
  await open()
  const next = () => find('.evidence-reader [data-citation-action="next"]')!
  const pager = next()
  pager.focus()
  await act_(() => pager.click())
  expect(shown()?.key).toBe('c2')
  expect(preview.documents.at(-1)).toBe('d1')
  await act_(() => pager.click())
  expect(shown()?.key).toBe('c3')
  expect(preview.documents.at(-1)).toBe('d2')
  // A web page is no document. The pager stays under the reader's hand.
  await act_(() => pager.click())
  expect(find('[data-preview]')).toBeNull()
  expect(find('.evidence-reader-empty')?.textContent).toContain('网页')
  expect(document.activeElement).toBe(pager)

  // Its passage has no original to open, so the focus goes to the tab.
  await escape()
  expect(find('.evidence-reader')).toBeNull()
  expect(document.activeElement?.getAttribute('role')).toBe('tab')
})

it('returns to the passage where it was left, then lets Escape close the panel', async () => {
  await act_(() => root.render(<Panel />))
  const body = find('[data-evidence-body]')!
  body.scrollTop = 140
  await open()
  expect(find('.evidence-reader')!.contains(document.activeElement)).toBe(false)
  expect(document.activeElement?.getAttribute('aria-label')).toBe('查看原文')
  body.scrollTop = 0

  await escape()
  expect(find('.evidence-reader')).toBeNull()
  expect(closed).not.toHaveBeenCalled()
  expect(body.scrollTop).toBe(140)
  expect(document.activeElement).toBe(find('[data-open-original]'))

  await escape()
  expect(closed).toHaveBeenCalledOnce()
})

it('offers no reader for a source that is no document', async () => {
  await act_(() => root.render(<Panel first={chunks[3]} />))
  expect(find('[data-open-original]')).toBeNull()
  expect(find('a[href="https://example.com/a"]')).not.toBeNull()
})

it('goes straight to the original from the answer, and Escape goes straight back', async () => {
  await act_(() => root.render(<Panel view="answer" />))
  await vi.waitFor(() => expect(find('[data-preview]')).not.toBeNull())
  expect(find('.evidence-reader-head')?.textContent).toContain('第 3 页')
  await escape()
  expect(closed).toHaveBeenCalledOnce()
})

it('says which passage it is, and shows its details at the press of a button', async () => {
  const passage = {
    ...chunk('c4', 'd3'),
    document_name: 'README.md',
    content: '## Try two searches\nWith the guide of this repository.',
  }
  await act_(() => root.render(<Panel view="answer" first={passage} />))
  await vi.waitFor(() => expect(find('[data-preview]')).not.toBeNull())
  const head = find('.evidence-reader-head')!
  expect(head.textContent).toContain('README.md')
  expect(head.textContent).toContain('Try two searches')
  const details = find('[data-source-details]')!
  expect(details.textContent).toBe('详情')
  await act_(() => details.click())
  expect(find('.evidence-reader')).toBeNull()
  expect(find('[data-evidence-source="c4"]')).not.toBeNull()
  // From there the original is one press away again.
  expect(document.activeElement).toBe(find('[data-open-original]'))
})

it('steps with J and K, but not in a field of the document', async () => {
  await act_(() => root.render(<Panel view="answer" />))
  await vi.waitFor(() => expect(find('[data-preview]')).not.toBeNull())
  const press = (target: HTMLElement, key: string) =>
    act_(() => {
      target.focus()
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      )
    })
  await press(find('[aria-label="page"]')!, 'j')
  expect(shown()?.key).toBe('c1')
  await press(find('[aria-label="查看原文"]')!, 'j')
  expect(shown()?.key).toBe('c2')
  await press(find('[aria-label="查看原文"]')!, 'k')
  expect(shown()?.key).toBe('c1')
})

it('shows the saved passage and the reason when the document cannot be opened', async () => {
  preview.failure = 'not-found'
  await act_(() => root.render(<Panel view="answer" />))
  await vi.waitFor(() => expect(find('[data-saved-passage]')).not.toBeNull())
  expect(find('[data-saved-passage] [role="alert"]')?.textContent).toBe(
    '文档不存在或已被删除。下面是引用时保存的片段。',
  )
  expect(find('[data-saved-passage]')?.textContent).toContain('Passage of c1')
  expect(find('[data-preview]')).toBeNull()
  // A document that is gone can be neither opened nor asked.
  expect(find('[data-ask-document]')).toBeNull()
})

it('hands the document to the next question without closing the dock', async () => {
  await act_(() => root.render(<Panel view="answer" />))
  await vi.waitFor(() => expect(find('[data-ask-document]')).not.toBeNull())
  await act_(() => find('[data-ask-document]')!.click())
  expect(asked).toHaveBeenCalledWith(chunks[0])
  expect(closed).not.toHaveBeenCalled()
})
