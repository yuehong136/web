import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { HighlightedCode } from '../code-highlight-protocol'
import { CodeHighlight } from '../code-highlight'

// Highlighting happens in a worker. The component decides what to ask it for
// and when, and shows the code plain until an answer for it is back.

/** A tree like the worker's: one coloured span holding the code. */
const tree = (code: string) =>
  ({
    type: 'root',
    children: [
      {
        type: 'element',
        tagName: 'pre',
        properties: { className: ['shiki'], tabIndex: 0 },
        children: [
          {
            type: 'element',
            tagName: 'code',
            properties: {},
            children: [
              {
                type: 'element',
                tagName: 'span',
                properties: { style: 'color:var(--shiki-token-keyword)' },
                children: [{ type: 'text', value: code }],
              },
            ],
          },
        ],
      },
    ],
  }) as HighlightedCode['tree']

const worker = vi.hoisted(() => ({
  requests: [] as {
    code: string
    language: string
    answer: (result: HighlightedCode | null) => void
  }[],
}))
vi.mock('@/components/chat/code-highlight-client', () => ({
  highlightInWorker: (code: string, language: string) =>
    new Promise<HighlightedCode | null>((answer) =>
      worker.requests.push({ code, language, answer }),
    ),
}))

let root: Root
let host: HTMLDivElement
const render = (code: string, language: string, streaming: boolean) =>
  act(async () =>
    root.render(
      <CodeHighlight code={code} language={language} streaming={streaming} />,
    ),
  )
const asked = () =>
  worker.requests.map(({ code, language }) => [code, language])
/** Answers the request at `index` the way the worker does. */
const answer = (index: number, failed = false) =>
  act(async () => {
    const { code, language, answer: resolve } = worker.requests[index]
    resolve(failed ? null : { language, tree: tree(code) })
  })
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms))
const coloured = () => host.querySelector('span[style]')?.textContent

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  worker.requests.length = 0
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// A streamed fence line arrives a few characters at a time, and the start of
// one language is often the name of another: `typ`, on the way to
// `typescript`, is Typst. Loading that grammar took over half a second in the
// middle of an answer.
it('asks for nothing while the fence line of a streamed block is arriving', async () => {
  // The half-written fence is closed for display, so the block is reported
  // as finished as often as not.
  for (const partial of ['t', 'typ', 'typescr', 'typescript']) {
    await render('', partial, true)
    await render('', partial, false)
    await render('\n', partial, false)
  }
  await wait(5000)
  expect(asked()).toEqual([])
  expect(host.textContent?.trim()).toBe('')

  await render('const answer = 42', 'typescript', true)
  await wait(0)
  expect(asked()).toEqual([['const answer = 42', 'typescript']])
})

it('shows the code plain until its colours arrive, in the same box', async () => {
  await render('const answer = 42', 'ts', false)
  expect(asked()).toEqual([['const answer = 42', 'ts']])
  // The plain block takes the highlighted block's class: nothing moves.
  const viewport = host.querySelector('pre')!
  expect(viewport.classList.contains('shiki')).toBe(true)
  expect(viewport.dataset.slot).toBe('code-block-content')
  expect(viewport.tabIndex).toBe(0)
  viewport.focus()
  expect(host.textContent).toBe('const answer = 42')
  expect(coloured()).toBeUndefined()

  await answer(0)
  expect(host.querySelector('pre')).toBe(viewport)
  expect(document.activeElement).toBe(viewport)
  expect(viewport.querySelector('pre, code code')).toBeNull()
  expect(coloured()).toBe('const answer = 42')
})

it('stays plain when the worker gives nothing', async () => {
  await render('const answer = 42', 'ts', false)
  await answer(0, true)
  expect(coloured()).toBeUndefined()
  expect(host.textContent).toBe('const answer = 42')

  // The next change is asked for again: the worker may be back.
  await render('const answer = 43', 'ts', false)
  await answer(1)
  expect(coloured()).toBe('const answer = 43')
})

it('keeps only the selected lines when a highlight arrives after folding', async () => {
  const preview = 'const first = 1\n'
  const full = preview + 'const second = 2\n'
  await render(full, 'ts', true)
  await wait(0)
  const viewport = host.querySelector('pre')!
  viewport.focus()

  await render(preview, 'ts', false)
  await answer(0)
  expect(viewport.textContent).toBe(preview)
  expect(coloured()).toBeUndefined()
  expect(asked().at(-1)?.[0]).toBe(preview.trimEnd())

  // Expand again before the preview pass returns. Its colours can be used
  // immediately, with the rest of the code visible in the same viewport.
  await render(full, 'ts', false)
  await answer(1)
  expect(coloured()).toBe(preview.trimEnd())
  expect(viewport.textContent).toBe(full)
  await answer(2)
  expect(coloured()).toBe(full.trimEnd())
  expect(viewport.textContent).toBe(full)
  expect(document.activeElement).toBe(viewport)
})

it('waits longer between passes as a streamed block grows', async () => {
  const passes = async (code: string, ms: number) => {
    const before = worker.requests.length
    await render(code, 'ts', true)
    await wait(ms)
    const sent = worker.requests.length - before
    if (sent) await answer(worker.requests.length - 1)
    return sent
  }
  // The first pass goes out at once; the next one 120 ms after it.
  expect(await passes('x'.repeat(200), 0)).toBe(1)
  expect(await passes('x'.repeat(201), 119)).toBe(0)
  await wait(1)
  expect(asked().at(-1)?.[0]).toHaveLength(201)
  await answer(1)

  // 8000 characters: 400 ms between passes.
  expect(await passes('y'.repeat(8000), 120)).toBe(1)
  expect(await passes('y'.repeat(8001), 399)).toBe(0)
  await wait(1)
  expect(asked().at(-1)?.[0]).toHaveLength(8001)
  await answer(3)

  // 80000 characters: a second, and no more.
  expect(await passes('z'.repeat(80000), 400)).toBe(1)
  expect(await passes('z'.repeat(80001), 999)).toBe(0)
  await wait(1)
  expect(asked().at(-1)?.[0]).toHaveLength(80001)
  await answer(5)

  // A finished block is highlighted at once.
  await render('z'.repeat(80002), 'ts', false)
  expect(asked().at(-1)?.[0]).toHaveLength(80002)
})

it('keeps one request out per block and asks only for the newest code', async () => {
  await render('a', 'ts', true)
  await wait(0)
  expect(asked()).toEqual([['a', 'ts']])

  // The worker is slow: three more passes come due before it answers.
  for (const code of ['ab', 'abc', 'abcd']) {
    await render(code, 'ts', true)
    await wait(200)
  }
  expect(asked()).toEqual([['a', 'ts']])
  expect(host.textContent).toBe('abcd')

  // Its colours are for the first pass; what was written since follows them
  // plain in the same element, so no text is missing or shown twice.
  await answer(0)
  expect(coloured()).toBe('a')
  expect(host.querySelector('code')?.textContent).toBe('abcd')
  expect(host.querySelectorAll('pre')).toHaveLength(1)
  expect(asked()).toEqual([
    ['a', 'ts'],
    ['abcd', 'ts'],
  ])
  await answer(1)
  expect(coloured()).toBe('abcd')

  // The end of the stream brings the same code: it is not asked for twice.
  await render('abcd', 'ts', false)
  expect(asked()).toHaveLength(2)
})

it('does not show colours that were made for another language', async () => {
  await render('x = 1', 'py', false)
  await render('x = 1', 'python', false)
  // The answer for `py` arrives after the fence line was completed.
  await answer(0)
  expect(coloured()).toBeUndefined()
  expect(asked()).toEqual([
    ['x = 1', 'py'],
    ['x = 1', 'python'],
  ])
  await answer(1)
  expect(coloured()).toBe('x = 1')
})

it('keeps the line break that ends the code so far out of a pass', async () => {
  // As the Markdown renderer hands it over: the line being written, then a
  // line break of its own.
  await render('const answer\n', 'ts', true)
  await wait(0)
  expect(asked()).toEqual([['const answer', 'ts']])
  await answer(0)

  // The next characters continue the highlighted line, not a new one.
  await render('const answer = 42\n', 'ts', true)
  expect(coloured()).toBe('const answer')
  expect(host.querySelector('code')?.textContent).toBe('const answer = 42\n')

  await wait(200)
  await answer(1)
  expect(coloured()).toBe('const answer = 42')
  expect(host.querySelector('code')?.textContent).toBe('const answer = 42\n')
  // The finished block is the same code: nothing more is asked for.
  await render('const answer = 42\n', 'ts', false)
  expect(asked()).toHaveLength(2)
})

it('shows other text plain instead of the pass made for what it replaced', async () => {
  await render('first answer', 'ts', false)
  await answer(0)
  expect(coloured()).toBe('first answer')

  await render('second answer', 'ts', false)
  expect(coloured()).toBeUndefined()
  expect(host.textContent).toBe('second answer')
  await answer(1)
  expect(coloured()).toBe('second answer')
})

it('drops an answer that arrives after the block is gone', async () => {
  await render('const answer = 42', 'ts', false)
  await act(async () => root.render(null))
  await answer(0)
  expect(host.textContent).toBe('')
})
