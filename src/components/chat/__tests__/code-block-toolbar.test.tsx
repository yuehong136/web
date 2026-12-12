import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { CodeBlock, codeFileExtension } from '../CodeBlock'

vi.mock('@/components/chat/code-highlight-client', () => ({
  highlightInWorker: async () => null,
}))
const download = vi.hoisted(() => vi.fn())
vi.mock('@/lib/download', () => ({ downloadTextFile: download }))

let root: Root
let host: HTMLDivElement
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
  download.mockReset()
  vi.unstubAllGlobals()
})

const block = () => host.querySelector<HTMLElement>('.code-block')!
const button = (name: string) =>
  host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
const lines = (count: number) =>
  Array.from({ length: count }, (_, i) => `line ${i + 1}`).join('\n')

it('shows the language and a live line count while streaming, and no tools', async () => {
  await act(async () =>
    root.render(<CodeBlock code={lines(3)} language="ts" streaming />),
  )
  expect(host.querySelector('[data-code-lines]')?.textContent).toBe('3 lines')
  expect(button(i18n.t('chat.code.wrap'))).toBeNull()
  expect(button('Copy')).toBeNull()
})

it('offers wrap, download, full view and copy once complete', async () => {
  await act(async () =>
    root.render(<CodeBlock code={lines(3)} language="Python" />),
  )
  const wrap = button(i18n.t('chat.code.wrap'))!
  expect(wrap.dataset.slot).toBe('code-block-wrap-button')
  expect(wrap.getAttribute('aria-pressed')).toBe('false')
  await act(async () => wrap.click())
  expect(block().dataset.wrap).toBe('true')
  expect(wrap.getAttribute('aria-pressed')).toBe('true')

  await act(async () => button(i18n.t('chat.code.download'))!.click())
  expect(download).toHaveBeenCalledWith(lines(3), 'snippet.py')
  expect(button(i18n.t('chat.code.expand'))).not.toBeNull()
  expect(button('Copy')).not.toBeNull()
  // The header stays in view while a long block scrolls past.
  expect(host.querySelector('.code-block-header')?.className).toContain(
    'sticky',
  )
  expect(block().className).toContain('overflow-clip')
})

it('folds long code until asked for the rest', async () => {
  await act(async () =>
    root.render(<CodeBlock code={lines(45)} language="text" />),
  )
  expect(block().dataset.folded).toBe('true')
  const viewport = block().querySelector('pre')!
  expect(viewport.textContent).toBe(lines(30) + '\n')
  const fold = host.querySelector<HTMLButtonElement>('.code-block-fold')!
  expect(fold.dataset.slot).toBe('code-block-fold-button')
  expect(document.getElementById(fold.getAttribute('aria-controls')!)).toBe(
    viewport.parentElement,
  )
  expect(fold.textContent).toBe('Show 15 more lines')
  expect(fold.getAttribute('aria-expanded')).toBe('false')
  await act(async () => fold.click())
  expect(block().dataset.folded).toBeUndefined()
  expect(fold.getAttribute('aria-expanded')).toBe('true')
  expect(block().querySelector('pre')).toBe(viewport)
  expect(viewport.textContent).toBe(lines(45))
  await act(async () => fold.click())
  expect(viewport.textContent).toBe(lines(30) + '\n')

  await act(async () => root.render(<CodeBlock code={lines(30) + '\n'} />))
  expect(host.querySelector('.code-block-fold')).toBeNull()
})

it('focuses the local code without scrolling only on keyboard expansion', async () => {
  await act(async () =>
    root.render(
      <>
        <CodeBlock code={lines(3)} />
        <CodeBlock code={lines(45)} />
      </>,
    ),
  )
  const viewport = host.querySelectorAll('pre')[1]
  const focus = vi.spyOn(viewport, 'focus')
  const fold = host.querySelector<HTMLButtonElement>('.code-block-fold')!
  fold.focus()
  await act(async () => fold.click())
  expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  expect(document.activeElement).toBe(viewport)

  fold.focus()
  await act(async () => fold.click())
  expect(document.activeElement).toBe(fold)
  await act(async () => {
    fold.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  })
  expect(fold.getAttribute('aria-expanded')).toBe('true')
  expect(document.activeElement).toBe(fold)
  expect(focus).toHaveBeenCalledTimes(1)
})

it('previews source lines even when wrapped, but copies and downloads everything', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const preview = 'const label = "' + '长行'.repeat(100) + '"\r\n\r\n'
  const code = preview + 'console.log(label)\r\n'
  await act(async () =>
    root.render(<CodeBlock code={code} language="ts" foldAfter={2} />),
  )
  await act(async () => button(i18n.t('chat.code.wrap'))!.click())
  expect(block().querySelector('code')?.textContent).toBe(preview)
  expect(block().querySelector('.code-block-fold')?.textContent).toBe(
    'Show 1 more line',
  )
  await act(async () => button('Copy')!.click())
  expect(writeText).toHaveBeenCalledWith(code)
  expect(block().querySelector('[aria-live="polite"]')?.textContent).toBe(
    i18n.t('common.copied'),
  )
  await act(async () => button(i18n.t('chat.code.download'))!.click())
  expect(download).toHaveBeenCalledWith(code, 'snippet.ts')
})

it('does not truncate live output or blocks with folding disabled', async () => {
  const code = lines(45)
  for (const props of [{ streaming: true }, { foldAfter: 0 }]) {
    await act(async () => root.render(<CodeBlock code={code} {...props} />))
    expect(block().querySelector('code')?.textContent).toBe(code)
    expect(block().querySelector('.code-block-fold')).toBeNull()
  }
})

it('names downloads by language', () => {
  expect(codeFileExtension('typescript')).toBe('ts')
  expect(codeFileExtension('bash')).toBe('sh')
  expect(codeFileExtension('unknown-lang')).toBe('txt')
})
