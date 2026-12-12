import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RunTimeline } from '../run-timeline'
import { CodeBlock } from '../CodeBlock'
import { ScopedTheme, setAppearance } from '@/themes'
import type { AgentTimelineNode } from '@/lib/streaming'
import { stubChatDOM } from './chat-dom'
import { setProductLanguage } from '@/locales/i18n'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import en from '@/locales/en-US/chat'
import zh from '@/locales/zh-CN/chat'
import { resource as ko } from '@/locales/ko-KR/chat'

// Reasoning steps render Markdown; the diagram vendor has an unresolved ESM import in Node.
vi.mock('@/components/chat/mermaid-diagram', () => ({
  MermaidDiagram: () => null,
}))
let root: Root
let host: HTMLDivElement
const node: AgentTimelineNode = {
  id: 'call-1',
  kind: 'tool',
  title: 'lookup',
  status: 'loading',
  metadata: { toolName: 'lookup' },
  content: { arguments: { q: 'fixture' } },
}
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

it('only shows actual steps, keeps user disclosure choice, and makes unfinished outcomes unconfirmed', async () => {
  await act(async () =>
    root.render(<RunTimeline nodes={[node]} phase="running" />),
  )
  // Each step is one line: its arguments and result stay behind the disclosure.
  const trace = host.querySelector<HTMLDetailsElement>('.run-trace')!
  expect(trace.open).toBe(false)
  const summary = trace.querySelector('summary')!
  expect(summary.textContent).toContain('1 step')
  expect(summary.textContent).not.toContain('fixture')
  expect(summary.textContent).toContain('Running')
  await act(async () => summary.click())
  const disclosure = trace.querySelector('details')!
  expect(disclosure.open).toBe(false)
  expect(disclosure.querySelector('summary code')?.textContent).toBe('lookup')
  disclosure.open = true
  expect(host.querySelector('[data-step-status="loading"]')).not.toBeNull()
  expect(host.querySelector('.text-shimmer')?.textContent).toBe('Running')
  await act(async () =>
    root.render(<RunTimeline nodes={[node]} phase="locallyStopped" />),
  )
  expect(trace.open).toBe(true)
  expect(trace.querySelector('details')).toBe(disclosure)
  expect(summary.textContent).toContain('1 unconfirmed')
  expect(summary.textContent).not.toContain('Running')
  expect(disclosure.open).toBe(true)
  expect(host.querySelector('[data-step-status="unconfirmed"]')).not.toBeNull()
  expect(host.querySelector('.animate-spin')).toBeNull()
  expect(host.textContent).not.toContain('Completed')
  expect(host.textContent).not.toContain('%')
})

it.each([0, false])(
  'preserves a confirmed %s result while other steps remain unconfirmed',
  async (result) => {
    await act(async () =>
      root.render(
        <RunTimeline
          phase="completed"
          nodes={[
            { ...node, status: 'success', content: { result } },
            { ...node, id: 'missing-result' },
          ]}
        />,
      ),
    )
    expect(host.querySelector('[data-step-status="success"]')).not.toBeNull()
    expect(
      host.querySelector('[data-step-status="unconfirmed"]'),
    ).not.toBeNull()
    expect(host.textContent).toContain(String(result))
  },
)

it('summarizes a list result as a count and shows the observed duration', async () => {
  await act(async () =>
    root.render(
      <RunTimeline
        phase="completed"
        nodes={[
          {
            ...node,
            status: 'success',
            metadata: { toolName: 'lookup', elapsedMs: 420 },
            content: { arguments: { q: 'x' }, result: [1, 2, 3] },
          },
        ]}
      />,
    ),
  )
  const summary = host.querySelector('.run-step summary')!
  expect(summary.textContent).toContain('Returned 3 items')
  expect(summary.querySelector('.run-step-duration')?.textContent).toBe('0.4s')
  // No approval controls: the web backend cannot pause a tool for confirmation.
  expect(host.querySelectorAll('button')).toHaveLength(0)
})

it('leads with retrieval: it shimmers while running, then reports the hits and keeps its log', async () => {
  const log = 'Searching 2 knowledge bases\nMatched 4 passages'
  await act(async () =>
    root.render(
      <RunTimeline
        nodes={[]}
        retrieval={{ status: 'loading', content: log }}
      />,
    ),
  )
  const step = () =>
    host.querySelector<HTMLElement>('[data-step-kind="retrieval"]')!
  expect(step().dataset.stepStatus).toBe('loading')
  expect(step().querySelector('.text-shimmer')?.textContent).toBe(
    'Retrieving...',
  )
  await act(async () =>
    root.render(
      <RunTimeline
        nodes={[node]}
        phase="completed"
        retrieval={{ status: 'complete', content: log, hits: 4 }}
      />,
    ),
  )
  expect(step().dataset.stepStatus).toBe('success')
  expect(step().querySelector('summary')?.textContent).toContain(
    'Searched knowledge',
  )
  expect(step().querySelector('summary')?.textContent).toContain(
    '4 passages found',
  )
  // Retrieval comes first, before the tool calls of the same answer
  const steps = [...host.querySelectorAll('.run-step')]
  expect(steps[0]).toBe(step())
  expect(steps).toHaveLength(2)
  expect(step().querySelector('details')?.textContent).toContain(
    'Matched 4 passages',
  )
  await act(async () =>
    root.render(
      <RunTimeline
        nodes={[]}
        retrieval={{ status: 'interrupted', content: '' }}
      />,
    ),
  )
  expect(step().dataset.stepStatus).toBe('unconfirmed')
  expect(step().textContent).toContain('Retrieval interrupted')
  expect(host.querySelector('.run-trace > summary')?.textContent).toContain(
    'Retrieval interrupted',
  )
})

it('summarizes observed outcomes without hiding a failed tool behind a successful answer', async () => {
  await act(async () => setProductLanguage('zh-CN'))
  await act(async () =>
    root.render(
      <RunTimeline
        phase="completed"
        retrieval={{ status: 'complete', hits: 4, content: 'private log' }}
        nodes={[
          {
            ...node,
            id: 'error',
            status: 'error',
            content: { error: 'private error' },
          },
          { ...node, id: 'retry', status: 'success' },
          { ...node, id: 'missing' },
          { ...node, id: 'answer', kind: 'answer', status: 'success' },
        ]}
      />,
    ),
  )
  const trace = host.querySelector<HTMLDetailsElement>('.run-trace')!
  expect(trace.open).toBe(false)
  const summary = trace.querySelector('summary')!
  expect(summary.textContent).toContain('4 步')
  expect(summary.textContent).toContain('命中 4 个片段')
  expect(summary.textContent).toContain('1 步失败')
  expect(summary.textContent).toContain('1 步未确认')
  expect(summary.textContent).not.toMatch(/private|fixture|%/)
  expect(summary.querySelector('[aria-live="polite"]')).not.toBeNull()
  await act(async () => setProductLanguage('en-US'))
  expect(summary.textContent).toContain('4 steps')
  expect(summary.textContent).toContain('1 failed')
  expect(summary.textContent).toContain('1 unconfirmed')
})

it('code follows the nearest appearance scope and updates without replacing the block', async () => {
  setAppearance({ mode: 'dark', preset: 'ink' })
  await act(async () =>
    root.render(
      <ScopedTheme theme="light" preset="clay" textScale={1.25}>
        <CodeBlock code="const x = 0" language="ts" />
      </ScopedTheme>,
    ),
  )
  const block = host.querySelector<HTMLElement>('.code-block')!
  expect(block.dataset.codeMode).toBe('light')
  expect(block.dataset.codePreset).toBe('clay')
  await act(async () =>
    root.render(
      <ScopedTheme theme="dark" preset="celadon" textScale={1.125}>
        <CodeBlock code="const x = 0" language="ts" />
      </ScopedTheme>,
    ),
  )
  expect(host.querySelector('.code-block')).toBe(block)
  expect(block.dataset.codeMode).toBe('dark')
  expect(block.dataset.codePreset).toBe('celadon')
  expect(block.textContent).toContain('const x = 0')
})

it.each([
  ['en-US', en, 'Run activity', 'Unconfirmed'],
  ['zh-CN', zh, '运行动态', '未确认'],
  ['ko-KR', ko, '실행 내역', '미확인'],
] as const)(
  'shared run activity renders without loading the Home catalog in %s',
  async (language, catalog, title, status) => {
    const isolated = createInstance()
    await isolated.init({
      lng: language,
      resources: { [language]: { translation: catalog } },
    })
    await act(async () =>
      root.render(
        <I18nextProvider i18n={isolated}>
          <RunTimeline nodes={[{ ...node, content: null }]} phase="failed" />
        </I18nextProvider>,
      ),
    )
    expect(host.textContent).toContain(title)
    expect(host.textContent).toContain(status)
    expect(host.textContent).not.toContain('home.agentTimeline')
    expect(
      isolated.getResource(language, 'translation', 'home'),
    ).toBeUndefined()
  },
)
