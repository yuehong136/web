import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { toRetrievalResultViewList } from '../adapters/retrieval-result'
import { ResultPanel } from '../result-panel'
import { ResultPreview } from '../result-preview-panel'
import type { RetrievalResult, RetrievalResultView } from '../types'

const chunk = (
  id: string,
  scores: Pick<
    RetrievalResult,
    'similarity' | 'vector_similarity' | 'term_similarity'
  >,
): RetrievalResult => ({
  chunk_id: id,
  text: `Passage ${id}`,
  doc_id: 'doc',
  docnm_kwd: 'HarnessX.html',
  kb_id: 'kb',
  ...scores,
})

// 第二条没有向量 / 词汇分，第三条全是真实 0，第四条的综合分被 PageRank 推过 1
const [valid, partial, zero, boosted] = toRetrievalResultViewList([
  chunk('valid', {
    similarity: 0.9,
    vector_similarity: 0.824,
    term_similarity: 0.5,
  }),
  chunk('partial', {
    similarity: 0.61,
    vector_similarity: null,
    term_similarity: null,
  }),
  chunk('zero', { similarity: 0, vector_similarity: 0, term_similarity: 0 }),
  chunk('boosted', {
    similarity: 10.62,
    vector_similarity: 0.7,
    term_similarity: 0.4,
  }),
])

let root: Root
let container: HTMLDivElement

const renderPanel = (results: RetrievalResultView[]) =>
  act(async () =>
    root.render(
      <ResultPanel
        kbId="kb"
        hasSearched
        docOptions={[]}
        onRetry={vi.fn()}
        onOpenConfig={vi.fn()}
        isSearching={false}
        results={results}
        totalResults={results.length}
        docAggs={[]}
        selectedDocIds={[]}
        showDocFilter={false}
        highlight={false}
        pageSize={20}
        onToggleDocFilter={vi.fn()}
        onDocFilter={vi.fn()}
        onClearDocFilter={vi.fn()}
        onSelectAllDocs={vi.fn()}
        onOpenResultPreview={vi.fn()}
        onPageSizeChange={vi.fn()}
      />,
    ),
  )

const cards = () =>
  [...container.querySelectorAll('article')].map((card) => card.textContent)

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('retrieval test scores', () => {
  it('shows missing scores as unavailable and keeps a real zero', async () => {
    await renderPanel([valid, partial, zero, boosted])
    const [validCard, partialCard, zeroCard, boostedCard] = cards()

    expect(validCard).toContain('Combined 90.0%')
    expect(validCard).toContain('Vector 82.4%')
    expect(validCard).toContain('Text 50.0%')
    expect(partialCard).toContain('Combined 61.0%')
    expect(partialCard).toContain('Vector Unavailable')
    expect(partialCard).toContain('Text Unavailable')
    expect(partialCard).not.toContain('0.0%')
    expect(zeroCard).toContain('Combined 0.0%')
    expect(zeroCard).toContain('Vector 0.0%')
    expect(zeroCard).toContain('Text 0.0%')
    expect(zeroCard).not.toContain('Unavailable')
    expect(boostedCard).toContain('Combined Unavailable')
    expect(boostedCard).not.toContain('100.0%')
    expect(container.textContent).toContain(
      '“Unavailable” means retrieval returned no valid score',
    )
  })

  it('keeps the retrieval order and explains nothing when every score is valid', async () => {
    await renderPanel([zero, valid])
    const ids = [...container.querySelectorAll('article')].map(
      (card) => card.querySelector('p')?.textContent,
    )
    expect(ids).toEqual(['ID: zero', 'ID: valid'])
    expect(container.textContent).not.toContain('Unavailable')
  })

  it('uses the Chinese copy for unavailable scores', async () => {
    await setProductLanguage('zh-CN')
    await renderPanel([partial])
    expect(cards()[0]).toContain('综合 61.0%')
    expect(cards()[0]).toContain('向量 不可用')
    expect(cards()[0]).toContain('文本 不可用')
    expect(container.textContent).toContain('“不可用”表示检索没有返回')
  })

  it('the preview Inspector distinguishes unavailable from zero', async () => {
    const renderPreview = (result: RetrievalResultView) =>
      act(async () =>
        root.render(
          <ResultPreview
            result={result}
            highlightEnabled={false}
            isMarkdownPreview={false}
            onTogglePreview={vi.fn()}
          />,
        ),
      )

    await renderPreview(partial)
    let preview = container.textContent
    expect(preview).toContain('Combined similarity: 61.0%')
    expect(preview).toContain('Vector: Unavailable')
    expect(preview).toContain('Text: Unavailable')

    await renderPreview(zero)
    preview = container.textContent
    expect(preview).toContain('Vector: 0.0%')
    expect(preview).toContain('Text: 0.0%')
    expect(preview).not.toContain('Unavailable')
  })
})

it('shows the reported page and opens only a matching dataset source through the document viewer', async () => {
  const view = (id: string, kbId = 'kb') => ({
    ...valid,
    id,
    doc: {
      ...valid.doc,
      id,
      datasetId: kbId,
      name: 'Policy & terms.pdf',
      page: 7,
    },
  })
  await renderPanel([
    view('doc/number 2'),
    view('outside', 'another-base'),
    view('..'),
    view(''),
  ])
  const links = container.querySelectorAll('article a')
  expect(links).toHaveLength(1)
  expect(links[0].getAttribute('href')).toBe(
    '/document/doc%2Fnumber%202/preview?name=Policy+%26+terms.pdf',
  )
  expect(links[0].getAttribute('target')).toBe('_blank')
  expect(links[0].getAttribute('rel')).toBe('noopener noreferrer')
  expect(cards()[0]).toContain('p. 7')
})

it('uses the displayed document name throughout a result and its source link', async () => {
  const name = '检索结果'.repeat(30) + '.pdf'
  const [item] = toRetrievalResultViewList([
    { ...chunk('match', { similarity: 0.7 }), doc_name: name },
  ])
  await renderPanel([
    item,
    { ...item, id: 'other', doc: { ...item.doc, datasetId: 'elsewhere' } },
  ])
  const heading = container.querySelector('article h3')
  expect(heading?.textContent).toBe(name)
  expect(heading?.getAttribute('title')).toBe(name)
  const links = container.querySelectorAll('article a')
  expect(links).toHaveLength(1)
  expect(
    new URL(links[0].getAttribute('href')!, 'http://test').searchParams.get(
      'name',
    ),
  ).toBe(name)
})
