import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MessageParts } from '../message-parts'
import { ChatTranscript } from '../chat-transcript'
import { AnswerIdentity } from '../answer-identity'
import { stubChatDOM } from './chat-dom'
import { setProductLanguage } from '@/locales/i18n'
import type { ReferenceChunk } from '@/utils/reference-replacer'

// The diagram's vendor highlighter has an unresolved extensionless ESM import in Node.
// Markdown, citations, tool steps and React escaping remain the real components.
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

it('retains interrupted content, honest step state and neutral reasoning details', async () => {
  await act(async () =>
    root.render(
      <ChatTranscript
        items={[
          {
            id: 'partial',
            role: 'assistant',
            phase: 'interrupted',
            body: (
              <MessageParts
                content="<think>internal reasoning</think>Partial answer"
                messageId="partial"
                run={{
                  phase: 'interrupted',
                  steps: [
                    {
                      id: 'lookup',
                      kind: 'tool',
                      title: 'lookup',
                      status: 'loading',
                      content: { arguments: {} },
                    },
                  ],
                }}
                onViewReference={() => {}}
              />
            ),
          },
        ]}
      />,
    ),
  )
  expect(
    host
      .querySelector('[data-message-id="partial"]')
      ?.getAttribute('data-run-phase'),
  ).toBe('interrupted')
  expect(host.querySelector('.markdown-content')?.textContent).toContain(
    'Partial answer',
  )
  expect(host.querySelector('[data-step-status="unconfirmed"]')).not.toBeNull()
  expect(host.querySelector('.animate-spin')).toBeNull()
  expect(host.querySelectorAll('[data-message-id]')).toHaveLength(1)
})

it('never shows citation protocol text while the answer streams', async () => {
  const stream = (content: string, references: ReferenceChunk[] = []) =>
    act(async () =>
      root.render(
        <MessageParts
          content={content}
          references={references}
          run={{ phase: 'running' }}
          onViewReference={() => {}}
        />,
      ),
    )
  // Before the final frame brings references: a quiet numbered placeholder,
  // and a marker still being typed is held back.
  await stream('Claim [ID:0] and more [ID')
  const body = () => host.querySelector('.markdown-content')?.textContent ?? ''
  expect(body()).not.toContain('[ID')
  expect(host.querySelector('sup')?.textContent).toBe('1')
  await stream('Claim [ID:0] and more [ID:1')
  expect(body()).not.toContain('[ID')
  // The final frame's references turn the placeholder into a chip.
  await stream('Claim [ID:0] and more [ID:1]', [
    {
      id: 'chunk-0',
      content: 'Evidence text',
      document_name: 'Evidence.pdf',
      document_id: 'doc-1',
      dataset_id: 'kb-1',
    },
  ])
  expect(body()).not.toContain('[ID')
  expect(host.querySelector('sup [data-citation-chip]')).not.toBeNull()
})

it('a completed body never loses small updates and preserves actual citation markers', async () => {
  const references: ReferenceChunk[] = [
    {
      id: 'chunk-0',
      content: 'Evidence text',
      document_name: 'Evidence.pdf',
      document_id: 'doc-1',
      dataset_id: 'kb-1',
    },
  ]
  // Like a WebKit pointer click, click() does not implicitly focus the button.
  // The workspace captures the opener synchronously when view is called.
  const view = vi.fn(() => document.activeElement)
  const render = (content: string) =>
    act(async () =>
      root.render(
        <MessageParts
          content={content}
          references={references}
          run={{ phase: 'completed' }}
          onViewReference={view}
        />,
      ),
    )
  await render('Evidence [ID:0]')
  expect(host.querySelector('sup')).not.toBeNull()
  expect(host.querySelector('.markdown-content')?.textContent).not.toContain(
    '[ID:0]',
  )
  await render('Evidence [ID:0].')
  expect(host.querySelector('.markdown-content')?.textContent).toContain('.')
  // The marker names its document. The first cited document is also visible
  // below the answer without expanding anything.
  const chip = host.querySelector<HTMLButtonElement>(
    'sup [data-citation-chip]',
  )!
  expect(chip.textContent).toBe('1Evidence')
  expect(chip.getAttribute('aria-label')).toBe('Citation 1: Evidence.pdf')
  const preview = host.querySelector<HTMLButtonElement>(
    '[data-source-preview]',
  )!
  expect(preview.textContent).toContain('Evidence')
  expect(
    preview.querySelector('[data-slot="file-kind-tile"]')?.textContent,
  ).toBe('PDF')
  await act(async () => preview.click())
  expect(view).toHaveLastReturnedWith(preview)
  expect(view).toHaveBeenCalledWith(references[0], references, {
    view: 'original',
    cited: references,
    messageId: undefined,
  })
  // The source pill expands to the cited sources; each opens its evidence
  const toggle = host.querySelector<HTMLButtonElement>(
    '[data-source-strip] [data-source-toggle]',
  )!
  expect(toggle.textContent).toContain('1 source')
  expect(host.querySelector('[data-source-chunk]')).toBeNull()
  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  const source = host.querySelector<HTMLButtonElement>(
    '[data-source-strip] [data-source-chunk]',
  )!
  expect(source.getAttribute('aria-label')).toBe('Citation 1: Evidence.pdf')
  await act(async () => source.click())
  expect(view).toHaveLastReturnedWith(source)
  expect(view).toHaveBeenLastCalledWith(references[0], references, {
    view: 'original',
    cited: [references[0]],
    messageId: undefined,
  })
  for (const selector of ['[data-retrieval-summary]', '[data-source-all]']) {
    const button = host.querySelector<HTMLButtonElement>(selector)!
    await act(async () => button.click())
    expect(view).toHaveLastReturnedWith(button)
    expect(view).toHaveBeenLastCalledWith(references[0], references, {
      view: 'chunks',
      cited: [references[0]],
      messageId: undefined,
    })
  }
})

it('historical tool rows without a result never become invented completed steps', async () => {
  await act(async () =>
    root.render(
      <MessageParts
        content="Answer"
        run={{
          phase: 'completed',
          steps: [
            {
              id: 'observed-call',
              kind: 'tool',
              title: 'lookup',
              status: 'loading',
            },
          ],
        }}
        onViewReference={() => {}}
      />,
    ),
  )
  expect(host.querySelectorAll('[data-step-status]')).toHaveLength(1)
  expect(host.querySelector('[data-step-status="unconfirmed"]')).not.toBeNull()
  expect(host.textContent).not.toContain('Completed')
})

it('renders unresolved citation markers as plain superscripts instead of protocol text', async () => {
  await act(async () =>
    root.render(
      <MessageParts
        content="History answer[ID:3]"
        messageId="history"
        run={{ phase: 'completed' }}
        onViewReference={() => {}}
      />,
    ),
  )

  expect(host.textContent).not.toContain('[ID:3]')
  const marker = host.querySelector('sup')
  expect(marker).not.toBeNull()
  expect(marker?.querySelector('button')).toBeNull()
})

it.each(['en-US', 'zh-CN'] as const)(
  'shows localized waiting only while an empty answer is active in %s',
  async (locale) => {
    await setProductLanguage(locale)
    const render = (
      content: string,
      phase:
        | 'running'
        | 'cancelRequested'
        | 'failed'
        | 'locallyStopped'
        | 'completed'
        | 'interrupted',
      thinking = '',
    ) =>
      act(async () =>
        root.render(
          <MessageParts
            content={content}
            thinking={thinking}
            run={{ phase }}
            onViewReference={() => {}}
          />,
        ),
      )
    for (const phase of ['running', 'cancelRequested'] as const) {
      await render('', phase)
      expect(host.querySelector('output')?.getAttribute('aria-label')).toBe(
        locale === 'en-US' ? 'Loading...' : '加载中...',
      )
      await render('First answer', phase)
      expect(host.querySelector('output')).toBeNull()
      expect(host.textContent).toContain('First answer')
      await render('', phase, 'Observed reasoning')
      expect(host.querySelector('output')).toBeNull()
      expect(host.querySelector('button[aria-expanded]')).not.toBeNull()
    }
    for (const phase of [
      'failed',
      'locallyStopped',
      'completed',
      'interrupted',
    ] as const) {
      await render('', phase)
      expect(host.querySelector('output')).toBeNull()
    }
  },
)

it('names the answering model with its provider logo and the answer time', async () => {
  const written = new Date()
  written.setHours(14, 32, 0, 0)
  await act(async () =>
    root.render(
      <MessageParts
        content="Answer"
        identity={{
          reference: 'deepseek-v3@DeepSeek',
          label: 'DeepSeek-V3.2',
          provider: 'DeepSeek',
          time: written.toISOString(),
        }}
        run={{ phase: 'completed' }}
        onViewReference={() => {}}
      />,
    ),
  )
  const identity = host.querySelector('[data-answer-identity]')!
  expect(identity.textContent).toBe('DeepSeek-V3.214:32')
  expect(identity.querySelector('time')?.dateTime).toBe(written.toISOString())
  // An older answer says its day, in the language of the page.
  const yesterday = new Date(written)
  yesterday.setDate(yesterday.getDate() - 1)
  await act(async () =>
    root.render(<AnswerIdentity time={yesterday.toISOString()} />),
  )
  const time = () => host.querySelector('time')!
  expect(time().textContent).toBe('Yesterday 14:32')
  await act(async () => setProductLanguage('zh-CN'))
  expect(time().textContent).toBe('昨天 14:32')
  await act(async () => root.render(<AnswerIdentity />))
  expect(time()).toBeNull()
})

it('formats the answer time once while the glyph moves with the text', async () => {
  const time = new Date().toISOString()
  const show = (pulse: number) =>
    act(async () =>
      root.render(
        <AnswerIdentity
          speaker="brand"
          glyphState="streaming"
          glyphPulse={pulse}
          time={time}
        />,
      ),
    )
  await show(1)
  const formats = vi.spyOn(Intl, 'DateTimeFormat')
  await show(2)
  await show(3)
  expect(formats).not.toHaveBeenCalled()
  formats.mockRestore()
})

it('names an answer without a known provider by its model alone', async () => {
  await act(async () =>
    root.render(
      <MessageParts
        content="Answer"
        identity={{
          reference: 'deepseek-v3@DeepSeek',
          label: 'DeepSeek-V3.2',
          provider: 'DeepSeek',
        }}
        run={{ phase: 'completed' }}
        onViewReference={() => {}}
      />,
    ),
  )
  const identity = host.querySelector('[data-answer-identity]')!
  expect(
    identity.querySelector('[data-model-identity] [data-slot="provider-logo"]'),
  ).not.toBeNull()
})

it('groups back-to-back citations into one chip whose card pages through them', async () => {
  const references: ReferenceChunk[] = [
    {
      id: 'a',
      content: 'Alpha passage',
      document_name: 'Retrieval paper.pdf',
      document_id: 'd1',
      dataset_id: 'kb',
      similarity: 0.82,
    },
    {
      id: 'b',
      content: 'Beta passage',
      document_name: 'Eval log.xlsx',
      document_id: 'd2',
      dataset_id: 'kb',
    },
    {
      id: 'c',
      content: 'Gamma passage',
      document_name: 'notes.md',
      document_id: 'd3',
      dataset_id: 'kb',
    },
  ]
  const view = vi.fn()
  await act(async () =>
    root.render(
      <MessageParts
        content="Claim [ID:0][ID:1][ID:0]. Other [ID:2]"
        messageId="m1"
        references={references}
        run={{ phase: 'completed' }}
        onViewReference={view}
      />,
    ),
  )
  const chips = [
    ...host.querySelectorAll<HTMLButtonElement>('sup [data-citation-chip]'),
  ]
  expect(chips).toHaveLength(2)
  expect(chips[0].textContent).toBe('1Retrieval paper+1')
  expect(chips[0].dataset.citationNumber).toBe('1,2')
  expect(chips[0].getAttribute('aria-label')).toBe(
    'Citation 1: Retrieval paper.pdf, and 1 more source',
  )
  expect(chips[1].textContent).toBe('3notes')
  await act(async () => chips[0].click())
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
  const card = document.querySelector<HTMLElement>('[role="dialog"]')!
  expect(card.textContent).toContain('Retrieval paper.pdf')
  expect(card.textContent).toContain('82%')
  expect(card.textContent).toContain('Alpha passage')
  expect(card.textContent).toContain('1/2')
  await act(async () =>
    card
      .querySelector<HTMLButtonElement>('[aria-label="Next source"]')!
      .click(),
  )
  expect(card.textContent).toContain('Eval log.xlsx')
  // No score was returned for this chunk, so none is shown
  expect(card.textContent).not.toContain('%')
  await act(async () =>
    card.querySelector<HTMLButtonElement>('[data-reference-details]')!.click(),
  )
  expect(view).toHaveBeenLastCalledWith(references[1], references, {
    view: 'sources',
    cited: references,
    messageId: 'm1',
  })
})

it('keeps normal superscripts and code examples separate from citations and retrieval hits', async () => {
  const references = [
    { id: 'a', content: 'First passage', document_name: 'First.md' },
    { id: 'b', content: 'Second passage', document_name: 'Second.md' },
    { id: 'c', content: 'Third passage', document_name: 'Third.md' },
  ]
  const view = vi.fn()
  const example = 'Area is x<sup>2</sup>. Example: `[ID:0]`.'
  const render = (content: string) =>
    act(async () =>
      root.render(
        <MessageParts
          content={content}
          references={references}
          run={{ phase: 'completed' }}
          onViewReference={view}
        />,
      ),
    )
  await render(example)
  expect(host.querySelector('sup')?.textContent).toBe('2')
  expect(host.querySelector('code')?.textContent).toContain('[ID:0]')
  expect(
    host.querySelector(
      '[data-citation-chip], [data-source-toggle], [data-source-chunk], [data-source-preview]',
    ),
  ).toBeNull()
  const all = host.querySelector<HTMLButtonElement>('[data-retrieval-summary]')!
  expect(all.textContent).toContain('Retrieved 3 chunks')
  expect(all.textContent).toContain('Not cited')
  await act(async () => all.click())
  expect(view).toHaveBeenLastCalledWith(references[0], references, {
    view: 'chunks',
    cited: [],
    messageId: undefined,
  })
  await render(`${example} Actual claim [ID:1].`)
  expect(host.querySelector('sup')?.textContent).toBe('2')
  expect(host.querySelectorAll('[data-citation-chip]')).toHaveLength(1)
  expect(
    host.querySelector('[data-citation-chip]')?.getAttribute('aria-label'),
  ).toBe('Citation 2: Second.md')
  expect(host.querySelector('[data-retrieval-summary]')?.textContent).toContain(
    'Retrieved 3 chunks, cited 1',
  )
})

it('keeps imported footnotes and example IDs separate from real passage links', async () => {
  const references = [
    { id: 'a', content: 'Only retrieved', document_name: 'First.md' },
    { id: 'b', content: 'Cited', document_name: 'Second.md' },
  ]
  const content = [
    'Footnotes <inline-citation>0</inline-citation> and <INLINE-CITATION-1>0</INLINE-CITATION-1>.',
    'Example <code>[ID:0]</code>.',
    '    const format = "[ID:0]";',
    'Actual claim [ID:1].',
  ].join('\n\n')
  await act(async () =>
    root.render(
      <MessageParts
        content={content}
        references={references}
        run={{ phase: 'completed' }}
        onViewReference={() => {}}
      />,
    ),
  )
  const body = host.querySelector('.markdown-content')!
  expect(body.textContent).toContain('Footnotes 0 and 0.')
  expect(body.textContent).toContain('Example [ID:0].')
  expect(body.textContent).toContain('const format = "[ID:0]";')
  expect(body.querySelectorAll('[data-citation-chip]')).toHaveLength(1)
  expect(
    body.querySelector('[data-citation-chip]')?.getAttribute('aria-label'),
  ).toBe('Citation 2: Second.md')
  expect(host.querySelector('[data-retrieval-summary]')?.textContent).toContain(
    'Retrieved 2 chunks, cited 1',
  )
})

it('signals a pause only after 600ms of unchanged running text and clears immediately on stop', async () => {
  vi.useFakeTimers()
  const draw = (
    content: string,
    phase: 'running' | 'interrupted' | 'cancelRequested' = 'running',
  ) =>
    act(async () =>
      root.render(
        <MessageParts
          content={content}
          run={{ phase }}
          onViewReference={() => {}}
        />,
      ),
    )
  const pause = () => host.querySelector('.markdown-content output')
  const tick = (time: number) =>
    act(async () => {
      vi.advanceTimersByTime(time)
    })
  try {
    await draw('First')
    await tick(599)
    expect(pause()).toBeNull()
    await tick(1)
    expect(pause()?.getAttribute('aria-label')).toBeTruthy()
    await draw('First part')
    expect(pause()).toBeNull()
    await tick(300)
    await draw('First part two')
    await tick(300)
    expect(pause()).toBeNull()
    await tick(300)
    expect(pause()).not.toBeNull()
    await draw('First part two', 'cancelRequested')
    expect(pause()).toBeNull()
    await draw('First part two', 'interrupted')
    await tick(1000)
    expect(pause()).toBeNull()
    expect(host.textContent).toContain('First part two')
  } finally {
    vi.useRealTimers()
  }
})

it('a closing research envelope alone cannot confirm retrieval on a failed or cancelled run', async () => {
  const trace = '<retrieving>Searching sources.<br/></retrieving>'
  const status = () =>
    host
      .querySelector('[data-step-kind="retrieval"]')
      ?.getAttribute('data-step-status')
  for (const phase of [
    'failed',
    'interrupted',
    'serverCancelled',
    'locallyStopped',
  ] as const) {
    await act(async () =>
      root.render(
        <MessageParts
          content={trace}
          run={{ phase }}
          onViewReference={() => {}}
        />,
      ),
    )
    expect(status()).toBe('unconfirmed')
    expect(host.textContent).toContain('Retrieval interrupted')
  }
  await act(async () =>
    root.render(
      <MessageParts
        content={trace + 'Partial answer'}
        run={{ phase: 'failed' }}
        onViewReference={() => {}}
      />,
    ),
  )
  expect(status()).toBe('success')
  expect(host.textContent).toContain('Partial answer')
})

it('renders the saved research trace in the interface language without adding it to the answer', async () => {
  const content =
    '<retrieving>[Wiki lookup] Checking the compiled wiki.<br/>[Composing the answer] Some questions remain unresolved.<br/></retrieving>Findings'
  await act(async () =>
    root.render(
      <MessageParts
        content={content}
        run={{ phase: 'completed' }}
        onViewReference={() => {}}
      />,
    ),
  )
  const toggle = host.querySelector<HTMLButtonElement>(
    '[data-run-timeline] button[aria-expanded]',
  )!
  expect(toggle).toBeTruthy()
  if (toggle.getAttribute('aria-expanded') !== 'true')
    await act(async () => toggle.click())
  await vi.waitFor(() =>
    expect(host.querySelector('.research-activity')?.textContent).toContain(
      'Check the compiled wiki',
    ),
  )
  await act(async () => {
    await setProductLanguage('zh-CN')
  })
  expect(host.querySelector('.research-activity')?.textContent).toContain(
    '查阅编译生成的 Wiki',
  )
  expect(host.querySelector('.research-activity')?.textContent).toContain(
    '部分问题仍缺少依据',
  )
  expect(host.querySelector('.markdown-content')?.textContent).toBe(
    'Findings\n',
  )
})

it('settles a reasoning step while the same answer is still streaming', async () => {
  const show = (status: 'loading' | 'success') =>
    act(async () =>
      root.render(
        <MessageParts
          content="Current answer"
          messageId="single"
          run={{
            phase: 'running',
            steps: [
              {
                id: 'plan',
                kind: 'reasoning',
                title: 'Plan',
                status,
                content: 'Consider the evidence',
              },
            ],
          }}
          onViewReference={() => {}}
        />,
      ),
    )
  await show('loading')
  expect(host.querySelector('[data-reasoning="thinking"]')).not.toBeNull()
  await show('success')
  expect(
    host.querySelector('[data-reasoning="complete"] button')?.textContent,
  ).toMatch(/^Thought for/)
  expect(
    host.querySelector('[data-run-phase="running"]')?.textContent,
  ).toContain('Current answer')
  expect(host.querySelector('[data-reasoning="thinking"]')).toBeNull()
})

it('keeps literal fallback answers visible across streaming, completion and history without turning tags into DOM', async () => {
  for (const phase of ['running', 'completed', undefined] as const) {
    for (const content of [
      '<abc>',
      '<b title="a > b">none</b>',
      '<img src="missing" alt="none">',
      '<span></span>',
      '2 < 3 & 4 > 1',
    ]) {
      await act(async () =>
        root.render(
          <MessageParts
            key={content}
            content={content}
            run={{ phase }}
            onViewReference={() => {}}
          />,
        ),
      )
      expect(host.textContent).toContain(content)
      expect(host.querySelector('abc, b[title], img[src="missing"]')).toBeNull()
    }
  }
  await act(async () =>
    root.render(
      <MessageParts
        content={'**Evidence** &lt; `<abc>`\n\nMeaning <abc> [ID:0]'}
        references={[
          { id: 'a', content: 'first', document_name: 'Evidence.md' },
        ]}
        run={{ phase: 'completed' }}
        onViewReference={() => {}}
      />,
    ),
  )
  expect(host.querySelector('strong')?.textContent).toBe('Evidence')
  expect(host.querySelector('code')?.textContent).toBe('<abc>')
  expect(host.textContent).toContain('Evidence <')
  expect(host.querySelectorAll('[data-citation-chip]')).toHaveLength(1)
})
