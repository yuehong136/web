import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { ChatMessage } from '../../types'
import { createContextManifest } from '@/lib/ai-workspace/contracts'
import { createHomeTurn } from '../../utils/home-context'
import { useHomeStore } from '@/stores/home'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import { ChatSection } from '../ChatSection'
import { HomeFrame } from './home-frame'

// W4：[ID:n] → <sup>n</sup> → 引用芯片；解析到的引用是按钮，编号与来源面板、详情侧栏
// 指向同一片段；连写的引用合成一个芯片；解析不到的保留文本语义，渲染为不可交互的上标

// @ant-design/x and the code-block renderers pull syntax-highlighter styles
// Vitest cannot resolve. Citations only need each bubble's contentRender and the
// merge of custom markdown components.
vi.mock('@/components/chat/CodeBlock', () => ({ CodeBlock: () => null }))
vi.mock('@/components/chat/MarkdownCodeBlock', () => ({
  markdownConfig: {},
  getMarkdownStreamingOptions: (isStreaming: boolean) => ({
    hasNextChunk: isStreaming,
  }),
  mergeMarkdownComponents: (components?: object) => components ?? {},
  useMarkdownComponents: (components?: object) => components ?? {},
}))
vi.mock('@/hooks/use-llm-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-llm-request')>()),
  useFetchMyLLMs: () => ({
    myLLMs: {
      OpenAI: {
        tags: 'chat',
        llm: [
          {
            id: 117,
            reference: '117',
            name: 'gpt-test',
            type: 'chat',
            used_token: 0,
            status: '0',
          },
        ],
      },
    },
    isLoading: false,
  }),
}))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({
    reference: '',
    isPending: false,
    isError: false,
  }),
}))
vi.mock('../ChatInputBox', () => ({ ChatInputBox: () => null }))
vi.mock('../SkillPanel', () => ({ SkillPanel: () => null }))
vi.mock('@/components/patterns/chat/chat-scroll-viewport', () => ({
  ChatScrollViewport: ({ children }: { children: ReactNode }) => (
    <div role="log">{children}</div>
  ),
}))

let root: Root
let container: HTMLDivElement

const chunk = (
  index: number,
  overrides: Partial<ReferenceChunk> = {},
): ReferenceChunk => ({
  id: `chunk-${index}`,
  content: `片段 ${index} 的内容`,
  document_id: 'doc-1',
  document_name: 'harness.pdf',
  dataset_id: 'kb-1',
  similarity: 0.62,
  ...overrides,
})

const answer = (
  content: string,
  references: ReferenceChunk[] = [],
): ChatMessage => ({
  id: 'answer-1',
  role: 'assistant',
  content,
  timestamp: '',
  references,
})

const render = (messages: ChatMessage[]) =>
  act(async () =>
    root.render(
      <HomeFrame>
        <ChatSection
          transcript={createTranscriptStore(messages)}
          inputValue=""
          onInputChange={() => undefined}
          onSend={() => undefined}
          onStop={() => undefined}
          isStreaming={false}
        />
      </HomeFrame>,
    ),
  )

// 等待浮层挂载和焦点归还
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

const markers = () => [...container.querySelectorAll<HTMLElement>('sup')]
const markerButtons = () =>
  [...container.querySelectorAll<HTMLButtonElement>('sup button')].map(
    (button) => button.dataset.citationNumber,
  )
// 详情在工作区证据面板打开（窄屏为 Sheet），标题是面板名，文档名在面板内
const evidenceText = () =>
  document.querySelector('[role="dialog"]:has(h2)')?.textContent ?? ''
const buttonWithText = (scope: ParentNode, text: string) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
    button.textContent?.includes(text),
  )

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
  await setProductLanguage('zh-CN')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('renders citations it cannot resolve as plain superscripts, not raw markers or buttons', async () => {
  // 终帧前停止、历史引用对不上：消息没有引用数据
  await render([answer('依据[ID:0]，另见[ID:3]。')])

  expect(container.textContent).not.toContain('[ID:')
  expect(markers().map((sup) => sup.textContent)).toEqual(['1', '4'])
  expect(container.querySelector('sup button, sup [tabindex]')).toBeNull()
})

it('leaves answers without citation markers untouched', async () => {
  await render([answer('没有引用的回答，x<sup>2</sup> 保持原样。')])

  expect(markers().map((sup) => sup.textContent)).toEqual(['2'])
  expect(container.querySelector('sup button')).toBeNull()
})

it('numbers repeated, out-of-order and unknown citations by reference position', async () => {
  const references = [
    chunk(0),
    chunk(1),
    chunk(2, { document_id: 'doc-2', document_name: 'report.pdf' }),
    chunk(3),
  ]
  await render([answer('乙[ID:2]甲[ID:0][ID:0]丁[ID:3]缺[ID:9]。', references)])

  // 解析到的是按钮，编号取引用位置 + 1；连写的同一引用合成一个芯片；
  // 越界的 [ID:9] 是不可交互的上标
  expect(markerButtons()).toEqual(['3', '1', '4'])
  const unknown = markers().find((sup) => !sup.querySelector('button'))
  expect(unknown?.textContent).toBe('10')

  // 正文只保留编号；打开浮层，再从“在面板中查看”打开证据面板
  const marker = container.querySelector<HTMLButtonElement>('sup button')!
  expect(marker.textContent).toBe('3')
  expect(marker.getAttribute('aria-label')).toBe('引用 3：report.pdf')
  await act(async () => marker.click())
  await settle()
  const popover = document.querySelector('[role="dialog"]')!
  expect(popover.textContent).toContain('report.pdf')
  expect(popover.textContent).toContain('片段 2 的内容')
  await act(async () => buttonWithText(popover, '在面板中查看')!.click())
  await settle()
  expect(evidenceText()).toContain('report.pdf')
  expect(evidenceText()).toContain('片段 2 的内容')
  expect(marker.getAttribute('aria-current')).toBe('true')
  const current = () =>
    document.querySelector<HTMLElement>('[data-evidence-source]')!
  const next = current().querySelector<HTMLButtonElement>(
    '[aria-label="下一个来源"]',
  )!
  expect(current().dataset.evidenceSource).toBe('chunk-2')
  next.focus()
  await act(async () => next.click())
  expect(current().dataset.evidenceSource).toBe('chunk-0')
  expect(marker.hasAttribute('aria-current')).toBe(false)
  // The middle uncited passage stays available in All chunks, outside this pager.
  await act(async () => next.click())
  expect(current().dataset.evidenceSource).toBe('chunk-3')
  expect(next.getAttribute('aria-disabled')).toBe('true')
  expect(document.activeElement).toBe(next)
  await act(async () => next.click())
  expect(current().dataset.evidenceSource).toBe('chunk-3')
  expect(
    container.querySelector('[data-citation-chip][aria-current]')?.textContent,
  ).toBe('4')
})

it('lists cited sources under the answer with the numbers their citations show', async () => {
  const references = [
    chunk(0),
    chunk(1, { document_id: 'doc-2', document_name: 'report.pdf' }),
    chunk(2),
    chunk(3, { similarity: 0.41 }),
  ]
  await render([answer('甲[ID:0]乙[ID:1]丙[ID:2]。', references)])
  expect(markerButtons()).toEqual(['1', '2', '3'])

  // One line of cited sources; the uncited chunk is only in the evidence panel
  const strip = container.querySelector('[data-source-strip]')!
  const toggle = strip.querySelector<HTMLButtonElement>('[data-source-toggle]')!
  expect(toggle.textContent).toContain('3 个来源')
  await act(async () => toggle.click())
  const chips = [
    ...strip.querySelectorAll<HTMLButtonElement>('[data-source-chunk]'),
  ]
  expect(chips.map((chip) => chip.getAttribute('aria-label'))).toEqual([
    '引用 1：harness.pdf',
    '引用 2：report.pdf',
    '引用 3：harness.pdf',
  ])
  expect(chips[0].textContent).toContain('相关度 62%')
  expect(container.querySelector('[data-retrieval-summary]')?.textContent).toBe(
    '检索到 4 个片段，引用其中 3 个',
  )

  await act(async () => chips[2].click())
  await settle()
  expect(evidenceText()).toContain('harness.pdf')
  expect(evidenceText()).toContain('片段 2 的内容')
  expect(evidenceText()).toMatch(/综合\s*62%/)
})

it('opens every retrieved chunk, cited or not, with its scores', async () => {
  const references = [
    chunk(0, { vector_similarity: 0.7, term_similarity: 0.5 }),
    chunk(1, { similarity: 0.41 }),
  ]
  await render([answer('甲[ID:0]。', references)])
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[data-retrieval-summary]')!
      .click(),
  )
  await settle()
  const panel = document.querySelector('[role="dialog"]:has(h2)')!
  expect(
    panel.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
  ).toContain('全部片段')
  const rows = [...panel.querySelectorAll('[data-evidence-chunks] button')]
  expect(rows.map((row) => row.textContent)).toEqual([
    expect.stringContaining('harness.pdf引用 1 · '),
    expect.stringContaining('harness.pdf未引用 · '),
  ])
  expect(rows[0].textContent).toContain('综合 62% · 向量 70% · 关键词 50%')
  expect(rows[1].textContent).toContain('41%')
})

it('resolves an old numeric message title and provider independently from the current model', async () => {
  const previous = useHomeStore.getState().selectedModelId
  useHomeStore.setState({ selectedModelId: '999' })
  const message = answer('Identity fixture')
  message.contextManifest = createContextManifest({
    scope: { identity: 'owner', threadId: 'thread' },
    messageId: message.id,
    stage: 'submitted',
    resources: [
      {
        kind: 'model',
        id: '117',
        label: '117',
        availability: 'unknown',
        origin: 'turn',
      },
    ],
  })
  try {
    await render([message])
    // The model shows in the header and above each answer with its logo
    expect(
      container.querySelector('[data-answer-identity] [data-model-identity]')
        ?.textContent,
    ).toBe('gpt-test')
    const identity = container.querySelector('[data-thread-identity]')
    expect(identity?.textContent).toBe('gpt-test')
    expect(
      identity
        ?.querySelector('[data-slot="provider-logo-mask"] [aria-hidden]')
        ?.getAttribute('style'),
    ).toContain('openai')
  } finally {
    useHomeStore.setState({ selectedModelId: previous })
  }
})

it('shows one inspectable snapshot per turn and keeps it open as text arrives', async () => {
  const { userMessage, assistantMessage } = createHomeTurn({
    content: 'Compare',
    scope: { identity: 'owner', threadId: 'thread' },
    resources: [
      {
        kind: 'knowledgeBase',
        id: 'kb',
        label: 'Reference collection',
        origin: 'inherited',
        availability: 'unknown',
      },
    ],
  })
  expect(userMessage.contextManifest).toBe(assistantMessage.contextManifest)
  await render([userMessage, assistantMessage])
  const selector = '[data-context-stage="submitted"]'
  expect(container.querySelectorAll(selector)).toHaveLength(1)
  const snapshot = container.querySelector<HTMLButtonElement>(selector)!
  expect(
    snapshot.closest('[data-message-role]')?.getAttribute('data-message-role'),
  ).toBe('assistant')
  expect(snapshot.querySelector('[data-answer-identity]')).not.toBeNull()
  expect(snapshot.querySelector('button, a, input')).toBeNull()
  await act(async () => snapshot.click())
  const view = document.querySelector('[data-context-card]')!
  await render([userMessage, { ...assistantMessage, content: 'First delta' }])
  expect(container.querySelector(selector)).toBe(snapshot)
  expect(snapshot.getAttribute('aria-expanded')).toBe('true')
  expect(document.querySelector('[data-context-card]')).toBe(view)
  expect(view.textContent).toContain('Reference collection')
  expect(view.querySelector('[data-context-activity]')).toBeNull()
})

it('opens this reply’s cited and uncited passages from its context without exposing tool inputs', async () => {
  const { assistantMessage } = createHomeTurn({
    content: 'Compare',
    scope: { identity: 'owner', threadId: 'thread' },
    resources: [
      {
        kind: 'tool',
        id: 'server',
        label: 'Library',
        availability: 'unknown',
        origin: 'turn',
      },
    ],
  })
  await render([
    {
      ...assistantMessage,
      isStreaming: false,
      content: 'Approved [ID:1]',
      references: [chunk(0), chunk(1)],
      timelineNodes: [
        { kind: 'system', id: 's', status: 'success', title: 'not a call' },
        {
          kind: 'tool',
          id: 't1',
          status: 'success',
          title: 'Lookup',
          content: { arguments: 'redacted content' },
        },
        { kind: 'tool', id: 't2', status: 'error', title: 'Lookup v2' },
      ],
    },
  ])
  const trigger = container.querySelector<HTMLButtonElement>(
    '[data-context-stage]',
  )!
  await act(async () => trigger.click())
  const activity = document.querySelector('[data-context-activity]')!
  expect(activity.textContent).toContain('检索到 2 个片段，引用其中 1 个')
  expect(activity.textContent).toContain('Lookup已完成')
  expect(activity.textContent).toContain('Lookup v2失败')
  expect(activity.textContent).not.toMatch(/not a call|redacted content/)
  await act(async () => activity.querySelector('button')!.click())
  await settle()
  expect(document.querySelector('[data-context-card]')).toBeNull()
  expect(
    document.querySelectorAll('[data-evidence-chunks] button'),
  ).toHaveLength(2)
})

it('uses the submitted app model in the title and leaves unattributed history generic', async () => {
  const message = answer('App answer')
  message.contextManifest = createContextManifest({
    scope: { identity: 'owner', threadId: 'thread' },
    messageId: message.id,
    stage: 'submitted',
    resources: [
      {
        kind: 'app',
        id: 'app-a',
        label: 'My app',
        origin: 'turn',
        availability: 'unknown',
      },
      {
        kind: 'model',
        id: '117',
        label: '117',
        origin: 'inherited',
        availability: 'unknown',
      },
    ],
  })
  await render([message])
  expect(
    container.querySelector('[data-answer-identity] [data-model-identity]')
      ?.textContent,
  ).toBe('gpt-test')
  await render([answer('Legacy answer')])
  // Unattributed history gets no invented model name
  expect(
    container.querySelector('[data-answer-identity]')?.textContent,
  ).not.toContain('gpt-test')
  expect(container.querySelector('article[aria-label="助手"]')).not.toBeNull()
})

it('keeps the actions of the latest answer visible and reveals earlier ones on hover', async () => {
  const first = answer('First answer')
  const second = { ...answer('Second answer'), id: 'answer-2' }
  await render([first, second])
  const bars = [...container.querySelectorAll('.chat-message-actions')]
  expect(bars).toHaveLength(2)
  expect(bars[0].hasAttribute('data-persistent')).toBe(false)
  expect(bars[1].hasAttribute('data-persistent')).toBe(true)
})
