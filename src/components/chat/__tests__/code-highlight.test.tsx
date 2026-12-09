import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CodeHighlight } from '../code-highlight'

// A streamed fence line arrives a few characters at a time, and the start of
// one language is often the name of another: `typ`, on the way to
// `typescript`, is Typst. Loading that grammar blocked the page for over half
// a second in the middle of an answer.

const loadCodeHighlighter = vi.hoisted(() =>
  vi.fn(async (language: string) => ({ highlighter: {}, language })),
)
const highlight = vi.hoisted(() =>
  vi.fn(
    (
      _code: string,
      _language: string,
      _theme: unknown,
      _options: { delay: number },
    ) => null,
  ),
)
vi.mock('@/components/chat/code-highlighter', () => ({ loadCodeHighlighter }))
vi.mock('react-shiki/core', () => ({ useShikiHighlighter: highlight }))
vi.mock('@/components/chat/shiki-engine', () => ({ CODE_THEME: {} }))

let root: Root
let host: HTMLDivElement
const render = (code: string, language: string, streaming: boolean) =>
  act(async () =>
    root.render(
      <CodeHighlight code={code} language={language} streaming={streaming} />,
    ),
  )
const requested = () => loadCodeHighlighter.mock.calls.map(([name]) => name)

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('loads no grammar while the fence line of a streamed block is arriving', async () => {
  // The half-written fence is closed for display, so the block is reported
  // as finished as often as not.
  for (const partial of ['t', 'typ', 'typescr', 'typescript']) {
    await render('', partial, true)
    await render('', partial, false)
    await render('\n', partial, false)
  }
  expect(requested()).toEqual(['text'])
  expect(host.textContent?.trim()).toBe('')

  await render('const answer = 42', 'typescript', true)
  expect(requested()).toEqual(['text', 'typescript'])
  expect(highlight.mock.lastCall?.slice(0, 2)).toEqual([
    'const answer = 42',
    'typescript',
  ])
})

it('waits longer between passes as a streamed block grows', async () => {
  const delay = () => highlight.mock.lastCall?.[3].delay
  await render('x'.repeat(200), 'ts', true)
  expect(delay()).toBe(120)
  await render('x'.repeat(8000), 'ts', true)
  expect(delay()).toBe(400)
  await render('x'.repeat(80000), 'ts', true)
  expect(delay()).toBe(1000)
  // A finished block is highlighted at once.
  await render('x'.repeat(80000), 'ts', false)
  expect(delay()).toBe(0)
})
