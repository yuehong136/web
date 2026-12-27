import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useQuestionEdit } from '@/components/chat/question-editor'
import { withQuote } from '@/lib/chat/quoted-question'
import { setProductLanguage } from '@/locales/i18n'
import { ComposerQuote } from '../composer-quote'
import { QuestionText } from '../question-text'

let root: Root
let host: HTMLDivElement
const render = (node: React.ReactNode) => act(async () => root.render(node))
const named = (label: string) =>
  [...host.querySelectorAll('button')].find(
    (el) => (el.getAttribute('aria-label') ?? el.textContent) === label,
  )!

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('shows what a question is about, and leaves other questions as they are', async () => {
  await render(<QuestionText content={withQuote('甲\n乙', '为什么？')} />)
  expect(host.querySelector('blockquote')?.textContent).toBe('甲\n乙')
  expect(host.textContent).toBe('甲\n乙为什么？')
  await render(<QuestionText content={'> a line I typed'} />)
  expect(host.innerHTML).toBe('&gt; a line I typed')
})

it('keeps its text while it closes, out of reach, and hands the focus to the draft', async () => {
  function Composer() {
    const [quote, setQuote] = useState('A passage')
    return (
      <form>
        <ComposerQuote quote={quote} onRemove={() => setQuote('')} />
        <textarea />
      </form>
    )
  }
  await render(<Composer />)
  const quote = host.querySelector('.composer-quote')!
  expect(quote.hasAttribute('inert')).toBe(false)
  expect(host.querySelector('figure')?.getAttribute('aria-label')).toBe(
    'Quoted text',
  )
  await act(async () => named('Remove quote').click())
  expect(quote.hasAttribute('inert')).toBe(true)
  expect(quote.textContent).toContain('A passage')
  expect(document.activeElement).toBe(host.querySelector('textarea'))
})

it('is not there before the first quote, and slides in with one that arrives', async () => {
  const quote = () => host.querySelector('.composer-quote')
  await render(<ComposerQuote quote="" onRemove={() => {}} />)
  expect(host.childElementCount).toBe(0)
  await render(<ComposerQuote quote="A passage" onRemove={() => {}} />)
  expect(quote()?.hasAttribute('data-arrives')).toBe(true)
  expect(quote()?.hasAttribute('data-open')).toBe(true)
  // One the draft came with has nowhere to slide in from.
  await render(<ComposerQuote key="new" quote="Kept" onRemove={() => {}} />)
  expect(quote()?.hasAttribute('data-arrives')).toBe(false)
})

it('edits an earlier question with its quote, or without it', async () => {
  const onEdit = vi.fn(() => true)
  function Question({ content }: { content: string }) {
    const { button, editor } = useQuestionEdit(content, onEdit)
    return editor ?? button
  }
  const field = () => host.querySelector('textarea')!
  const enter = () =>
    act(
      async () =>
        void field().dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            cancelable: true,
          }),
        ),
    )
  await render(<Question content={withQuote('A passage', 'Why?')} />)
  await act(async () => named('Edit question').click())
  expect(field().value).toBe('Why?')
  await enter()
  expect(onEdit).toHaveBeenLastCalledWith('> A passage\n\nWhy?')
  await act(async () => named('Remove quote').click())
  await enter()
  expect(onEdit).toHaveBeenLastCalledWith('Why?')
})
