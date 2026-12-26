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
  const trace = host.querySelector<HTMLElement>('.run-trace')!
  const summary = trace.querySelector<HTMLButtonElement>(':scope > button')!
  expect(summary.getAttribute('aria-expanded')).toBe('false')
  expect(summary.textContent).toContain('1 step')
  expect(summary.textContent).toContain('lookup')
  expect(summary.textContent).not.toContain('fixture')
  expect(summary.textContent).toContain('Running')
  await act(async () => summary.click())
  const disclosure = trace.querySelector<HTMLButtonElement>('.run-step button')!
  expect(disclosure.getAttribute('aria-expanded')).toBe('false')
  expect(disclosure.querySelector('code')?.textContent).toBe('lookup')
  await act(async () => disclosure.click())
  const details = document.getElementById(
    disclosure.getAttribute('aria-controls')!,
  )!
  expect(details.textContent).toContain('fixture')
  await act(async () => summary.click())
  expect(summary.getAttribute('aria-expanded')).toBe('false')
  await act(async () => summary.click())
  expect(host.querySelector('[data-step-status="loading"]')).not.toBeNull()
  expect(host.querySelector('.text-shimmer')?.textContent).toBe('Running')
  await act(async () =>
    root.render(<RunTimeline nodes={[node]} phase="locallyStopped" />),
  )
  expect(summary.getAttribute('aria-expanded')).toBe('true')
  expect(trace.querySelector('.run-step button')).toBe(disclosure)
  expect(summary.textContent).toContain('1 unconfirmed')
  expect(summary.textContent).not.toContain('Running')
  expect(disclosure.getAttribute('aria-expanded')).toBe('true')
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
  const summary = host.querySelector('.run-step button')!
  expect(summary.textContent).toContain('Returned 3 items')
  expect(summary.querySelector('.run-step-duration')?.textContent).toBe('0.4s')
  // No approval controls: the web backend cannot pause a tool for confirmation.
  expect(host.querySelectorAll('button')).toHaveLength(2)
  expect(host.querySelector('button:not([aria-expanded])')).toBeNull()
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
  const trigger = step().querySelector('button')!
  expect(step().querySelectorAll('button')).toHaveLength(1)
  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  const logPanel = document.getElementById(
    trigger.getAttribute('aria-controls')!,
  )!
  expect(logPanel.textContent).toContain(log)
  await act(async () =>
    root.render(
      <RunTimeline
        nodes={[node]}
        phase="completed"
        retrieval={{ status: 'complete', content: log, hits: 4 }}
      />,
    ),
  )
  expect(host.querySelector('.run-trace > button')).toBe(trigger)
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(step().querySelector('button')?.getAttribute('aria-expanded')).toBe(
    'true',
  )
  expect(step().dataset.stepStatus).toBe('success')
  expect(step().querySelector('button')?.textContent).toContain(
    'Searched knowledge',
  )
  expect(step().querySelector('button')?.textContent).toContain(
    '4 passages found',
  )
  // Retrieval comes first, before the tool calls of the same answer
  const steps = [...host.querySelectorAll('.run-step')]
  expect(steps[0]).toBe(step())
  expect(steps).toHaveLength(2)
  expect(step().querySelector('.run-step-content')?.textContent).toContain(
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
  expect(step().querySelector('[aria-live]')?.textContent).toContain(
    'Retrieval interrupted',
  )
  expect(step().querySelector('button')).toBeNull()
})

it('reports observed zero hits without inventing a disclosure for an empty log', async () => {
  await act(async () =>
    root.render(
      <RunTimeline
        nodes={[]}
        retrieval={{ status: 'complete', content: '', hits: 0 }}
      />,
    ),
  )
  const summary = host.querySelector('.run-trace-summary')!
  expect(summary.textContent).toContain('0 passages found')
  expect(summary.textContent).toContain('Searched knowledge')
  expect(host.querySelector('button')).toBeNull()
  await act(async () =>
    root.render(
      <RunTimeline
        nodes={[]}
        retrieval={{ status: 'complete', content: 'Finished' }}
      />,
    ),
  )
  expect(host.querySelector('.run-trace-summary')?.textContent).not.toContain(
    '0 passages found',
  )
  expect(host.querySelectorAll('button')).toHaveLength(1)
})

it('says what deep research looks up, then how much it found, in the interface language', async () => {
  await act(async () => setProductLanguage('zh-CN'))
  const log = [
    'Searching by `差旅住宿标准`...',
    'Retrieval 12 results in 1834.6ms',
    'Checking the sufficiency for retrieved information.',
    'Next step is to search for the following questions:',
    ' - 海外出差是否适用',
    'Searching by `海外出差 住宿`...',
  ]
  const show = (
    status: 'loading' | 'complete',
    content: string[],
    hits?: number,
  ) =>
    act(async () =>
      root.render(
        <RunTimeline
          nodes={[]}
          phase={status === 'loading' ? 'running' : 'completed'}
          retrieval={{ status, content: content.join('\n'), hits }}
        />,
      ),
    )
  await show('loading', log.slice(0, 1))
  // The list of steps is fetched for the first log, before it is opened. Until
  // it is here the plain log shows, so the search is named either way.
  expect(host.querySelector('.run-step-content')?.textContent).toContain(
    '差旅住宿标准',
  )
  await act(async () => vi.dynamicImportSettled())
  const title = () => host.querySelector('.run-trace-summary')!
  expect(title().textContent).toBe('正在检索：差旅住宿标准')
  expect(title().querySelector('.text-shimmer')).not.toBeNull()
  await act(async () => host.querySelector('button')!.click())
  await show('loading', log)
  expect(title().textContent).toBe('正在检索：海外出差 住宿')
  const steps = [...host.querySelectorAll('.research-activity ol > li')]
  expect(steps.map((step) => step.textContent)).toEqual([
    '检索“差旅住宿标准”',
    '命中 12 个片段1.8秒',
    '核对资料是否足够回答',
    '还要查清这些问题海外出差是否适用',
    '检索“海外出差 住宿”',
  ])
  expect(steps[3].querySelectorAll('ul > li')).toHaveLength(1)
  const done = [
    ...log,
    'Retrieval 5 results in 40.2ms',
    "Yes, the retrieved information is sufficient for '住宿标准'.",
    'Rerank model unavailable',
  ]
  await show('complete', done, 14)
  expect(host.querySelector('button')?.getAttribute('aria-expanded')).toBe(
    'true',
  )
  // The passages behind the answer are not those a search found: the first one
  // alone reports 12 below this title.
  expect(title().textContent).toBe('检索 2 次选出 14 个片段')
  await act(async () => setProductLanguage('en-US'))
  expect(title().textContent).toBe('2 searches14 passages kept')
  await act(async () => setProductLanguage('zh-CN'))
  expect(host.querySelector('.research-activity')?.textContent).toContain(
    '资料已足够回答“住宿标准”Rerank model unavailable',
  )
  await show('complete', done)
  expect(title().textContent).toBe('检索 2 次命中 17 个片段')
  await act(async () => setProductLanguage('en-US'))
  expect(title().textContent).toBe('2 searches17 passages found')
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
  const trace = host.querySelector<HTMLElement>('.run-trace')!
  const summary = trace.querySelector<HTMLButtonElement>(':scope > button')!
  expect(summary.getAttribute('aria-expanded')).toBe('false')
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

it.each(['en-US', 'zh-CN'] as const)(
  'shows an explicit null or empty tool result in %s without completing a missing result',
  async (language) => {
    await act(async () => setProductLanguage(language))
    const values = [null, '', 0, false, [], {}]
    const calls = values.map((result, i) => ({
      ...node,
      id: 'result-' + i,
      status: 'success' as const,
      content: { result },
    }))
    await act(async () =>
      root.render(<RunTimeline phase="completed" nodes={[...calls, node]} />),
    )
    const rows = host.querySelectorAll<HTMLElement>('.run-step')
    expect(rows).toHaveLength(values.length + 1)
    await act(async () =>
      host.querySelector<HTMLButtonElement>('.run-trace > button')!.click(),
    )
    for (const [i, value] of values.entries()) {
      const button = rows[i].querySelector<HTMLButtonElement>('button')!
      await act(async () => button.click())
      const details = document.getElementById(
        button.getAttribute('aria-controls')!,
      )!
      expect(rows[i].dataset.stepStatus).toBe('success')
      expect(details.textContent).toContain(JSON.stringify(value))
      expect(details.textContent).toContain(
        language === 'en-US' ? 'Result' : '结果',
      )
    }
    expect(rows[values.length].dataset.stepStatus).toBe('unconfirmed')
  },
)
