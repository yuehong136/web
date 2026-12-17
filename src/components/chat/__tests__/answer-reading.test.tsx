import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MessageParts } from '../message-parts'
import { stubChatDOM } from './chat-dom'
import { setProductLanguage } from '@/locales/i18n'
import type { ReferenceChunk } from '@/utils/reference-replacer'

vi.mock('@/components/chat/mermaid-diagram', () => ({
  MermaidDiagram: () => null,
}))

let root: Root
let host: HTMLDivElement
beforeEach(async () => {
  stubChatDOM()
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

const refs = [
  { id: 'fact', document_name: 'Source.md', content: 'passage' },
] as ReferenceChunk[]
async function answer(content: string, streaming = false, id = 'first') {
  await act(async () =>
    root.render(
      <MessageParts
        content={content}
        messageId={id}
        references={refs}
        run={{ phase: streaming ? 'running' : 'completed' }}
        onViewReference={() => {}}
      />,
    ),
  )
  // The views, the outline and the reader load on demand.
  await act(() => vi.dynamicImportSettled())
  await act(async () => {
    await new Promise(requestAnimationFrame)
  })
}

it('offers visual views only for completed, plain structured tables', async () => {
  const text = [
    '| Round | Recall | Accuracy |',
    '| --- | --- | --- |',
    '| A | 70% | 98% |',
    '| B | 84% | 89% |',
    '| C | 92% | 94% |',
  ].join('\n')
  await answer(text, true)
  expect(host.querySelector('.answer-views')).toBeNull()
  await answer(text)
  await act(() => vi.dynamicImportSettled())
  expect(host.querySelectorAll('.answer-bars button')).toHaveLength(3)
  const pick = async (label: string) => {
    const button = Array.from(
      host.querySelectorAll<HTMLElement>('[role=radio]'),
    ).find((el) => el.textContent === label)!
    await act(async () => button.click())
  }
  await pick('Accuracy')
  expect(host.querySelector('.answer-chart-readout')?.textContent).toContain(
    '94%',
  )
  await pick('Table')
  expect(host.querySelectorAll('.chat-table-grid td')).toHaveLength(9)
  await answer(text.replace('92%', '92% [ID:0]'))
  expect(host.querySelector('.answer-views')).toBeNull()
  expect(
    host.querySelector('.chat-table-grid [data-citation-chip]'),
  ).not.toBeNull()
})

it('indexes actual headings, even duplicates, after the last frame', async () => {
  const text =
    '## First\n\n> ## Quote\n\n```md\n# Code\n```\n\n## Next\n\n### Next\n\nEnd'
  await answer(text, true)
  expect(host.querySelector('.answer-outline')).toBeNull()
  await answer(text)
  const items = host.querySelectorAll<HTMLButtonElement>(
    '.answer-outline li button',
  )
  expect(items).toHaveLength(3)
  expect(items[2].textContent).toContain('Next')
  expect(host.querySelector('.answer-outline')?.textContent).not.toContain(
    'Quote',
  )
  const target = host.querySelector('h3')!
  target.scrollIntoView = vi.fn()
  await act(async () => items[2].click())
  expect(target.scrollIntoView).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(host.querySelector('h3'))
  await answer('## Short\n\nOnly one heading')
  expect(host.querySelector('.answer-outline')).toBeNull()
})

it('keeps citations and inline formatting in explicitly marked alerts', async () => {
  const text =
    '> [!TIP]\n> Check **this** [ID:0].\n\n> Plain quote\n\n> [!CUSTOM]\n> Keep it\n\n> [!NOTE] literal'
  await answer(text, true)
  await answer(text)
  const note = host.querySelector('[role=note]')
  expect(note?.getAttribute('data-kind')).toBe('tip')
  expect(note?.querySelector('strong')?.textContent).toBe('this')
  expect(note?.querySelector('[data-citation-chip]')).not.toBeNull()
  expect(host.querySelectorAll('blockquote')).toHaveLength(3)
  expect(host.textContent).toContain('[!CUSTOM]')
  expect(host.textContent).toContain('[!NOTE] literal')
})

it('allows local checklist review with reset and isolates messages', async () => {
  const text = '- [x] **Confirm**\n- [ ] Inspect [ID:0]'
  await answer(text, true)
  expect(host.querySelector('.answer-tasks')).toBeNull()
  await answer(text)
  const boxes = () =>
    host.querySelectorAll<HTMLButtonElement>('.answer-tasks [role=checkbox]')
  expect(boxes()).toHaveLength(2)
  expect(boxes()[0].getAttribute('aria-checked')).toBe('true')
  expect(
    host.querySelector('.answer-tasks [data-citation-chip]'),
  ).not.toBeNull()
  const progress = () => host.querySelector('progress')?.value
  expect(progress()).toBe(1)
  await act(async () => boxes()[1].click())
  expect(progress()).toBe(2)
  await act(async () =>
    host
      .querySelector<HTMLButtonElement>('[aria-label="Reset checks"]')!
      .click(),
  )
  expect(progress()).toBe(1)
  await act(async () => boxes()[1].click())
  await answer(text.replace('Inspect', 'Review'))
  expect(progress()).toBe(1)
  await act(async () => boxes()[1].click())
  await answer(text.replace('Inspect', 'Review'), false, 'second')
  expect(progress()).toBe(1)
  await answer('- Plain\n- [x] mixed\n\n- [ ] next')
  expect(host.querySelector('.answer-tasks')).toBeNull()
  expect(host.textContent).toContain('mixed')
})

it('converts dated bullets and preserves linked, undated and invalid items', async () => {
  const text = '- **2026-02-10** — Start\n- 2026年3月2日：Launch'
  await answer(text)
  expect(host.querySelectorAll('.answer-event')).toHaveLength(2)
  const reverse = host.querySelector<HTMLButtonElement>(
    '.answer-timeline button',
  )!
  await act(async () => reverse.click())
  expect(host.querySelector('.answer-date')?.textContent).toBe('2026年3月2日')
  for (const other of ['Undated', '2026-02-30', '2026-02-01 [ID:0]']) {
    await answer(text.replace('2026-02-10', other))
    expect(host.querySelector('.answer-event')).toBeNull()
    expect(host.querySelectorAll('.markdown-content li')).toHaveLength(2)
  }
})

it('keeps shared fields in source data while switching to differences', async () => {
  await answer(
    'Plan | Cost | Region\n---|---|---\nA | Low | East\nB | High | East',
  )
  expect(host.querySelectorAll('.answer-option')).toHaveLength(2)
  const toggle = host.querySelector<HTMLButtonElement>(
    '.answer-compare button',
  )!
  await act(async () => toggle.click())
  expect(host.querySelector('.answer-deck')?.textContent).not.toContain('East')
  await act(async () => toggle.click())
  expect(host.querySelector('.answer-deck')?.textContent).toContain('East')
})
