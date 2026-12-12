import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore } from 'zustand/vanilla'
import { createTranscriptStore } from '@/lib/chat/transcript-store'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { setProductLanguage } from '@/locales/i18n'
import { createInitialConfig } from '../../constants'
import type { PreviewMessage } from '../../types'
import { PreviewPane, type PreviewPaneProps } from '../preview-pane'

/** What rendered: the pane itself, and every answer body by its text. */
const rendered = vi.hoisted(() => ({ pane: 0, answers: [] as string[] }))
vi.mock('@/lib/clipboard', () => ({ copyToClipboardWithFeedback: vi.fn() }))
vi.mock('../preview-answer', () => ({
  PreviewAnswer: ({
    content,
    runPhase,
  }: {
    content: string
    runPhase?: string
  }) => {
    rendered.answers.push(content)
    return <div data-answer-phase={runPhase}>{content}</div>
  },
}))
vi.mock('@/components/chat/ReferenceDetailSheet', () => ({
  ReferenceDetailSheet: () => null,
}))
vi.mock('@/components/patterns', async (original) => {
  const actual = await original<typeof import('@/components/patterns')>()
  return {
    ...actual,
    // The pane renders its shell whenever it renders itself.
    StudioPanelShell: (
      shell: ComponentProps<typeof actual.StudioPanelShell>,
    ) => {
      rendered.pane++
      return <actual.StudioPanelShell {...shell} />
    },
  }
})
let container: HTMLDivElement
let root: Root
let props: PreviewPaneProps
const thread = (messages: PreviewMessage[] = []) =>
  createTranscriptStore(messages)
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
  rendered.pane = 0
  rendered.answers.length = 0
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  props = {
    savedConfig: createInitialConfig({}),
    isDirty: false,
    previewStale: false,
    requiredVariables: false,
    saving: false,
    transcript: thread(),
    draft: createStore<string>(() => 'hello'),
    isStreaming: false,
    status: 'idle',
    runDetails: null,
    handleSendPreviewMessage: vi.fn(),
    handleStopOutput: vi.fn(),
    handleRetryPreview: vi.fn(),
    handleSaveAndPreview: vi.fn(),
    onReset: vi.fn(),
    focused: false,
    onFocus: vi.fn(),
  }
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const render = async () => {
  await act(async () => root.render(<PreviewPane {...props} />))
}
const key = async (options: KeyboardEventInit = {}) => {
  await act(async () =>
    container.querySelector('textarea')!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        ...options,
      }),
    ),
  )
}
const type = async (text: string) => {
  const textarea = container.querySelector('textarea')!
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    'value',
  )!.set!
  await act(async () => {
    setValue.call(textarea, text)
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
describe('Studio test chat composer', () => {
  it('uses shared reply actions and blocks regeneration when the draft changes', async () => {
    props.transcript = thread([
      { id: 'answer-1', role: 'assistant', content: 'Saved reply' },
    ])
    props.status = 'completed'
    await render()
    const regenerate = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Regenerate"]',
    )
    expect(regenerate).not.toBeNull()
    await act(async () => regenerate!.click())
    expect(props.handleRetryPreview).toHaveBeenCalledOnce()
    props.isDirty = true
    await render()
    expect(
      container.querySelector('button[aria-label="Regenerate"]'),
    ).toBeNull()
  })
  it.each(['isDirty', 'previewStale', 'requiredVariables', 'saving'] as const)(
    'blocks sends when %s is true',
    async (flag) => {
      props[flag] = true
      await render()
      await key()
      expect(props.handleSendPreviewMessage).not.toHaveBeenCalled()
      expect(
        (
          container.querySelector(
            '[aria-label="Send message"]',
          ) as HTMLButtonElement
        ).disabled,
      ).toBe(true)
    },
  )
  it('ignores IME Enter and Shift+Enter while allowing a normal Enter', async () => {
    await render()
    await act(async () =>
      container
        .querySelector('textarea')!
        .dispatchEvent(
          new CompositionEvent('compositionstart', { bubbles: true }),
        ),
    )
    await key()
    expect(props.handleSendPreviewMessage).not.toHaveBeenCalled()
    await act(async () =>
      container
        .querySelector('textarea')!
        .dispatchEvent(
          new CompositionEvent('compositionend', { bubbles: true }),
        ),
    )
    await key({ shiftKey: true })
    await key({ isComposing: true })
    expect(props.handleSendPreviewMessage).not.toHaveBeenCalled()
    await key()
    expect(props.handleSendPreviewMessage).toHaveBeenCalledWith('hello')
  })
  it('shows saved configuration semantics and does not display a disabled local max-token value', async () => {
    props.runDetails = {
      model: '117',
      modelIdentity: {
        reference: '117',
        label: 'recorded-model',
        provider: 'OpenAI',
      },
      overrides: {},
      knowledgeCount: 1,
      elapsedMs: 0,
      status: 'completed',
    }
    props.savedConfig = { ...props.savedConfig!, llm_id: '118' }
    props.transcript = thread([
      {
        id: 'recorded-answer',
        role: 'assistant',
        content: 'Answer',
        modelIdentity: props.runDetails.modelIdentity,
        references: [
          { id: 'chunk-1', content: 'One' },
          { id: 'chunk-2', content: 'Two' },
        ],
      },
    ])
    await render()
    expect(container.querySelector('[data-answer-identity]')?.textContent).toBe(
      'recorded-model',
    )
    const button = container.querySelector<HTMLButtonElement>(
      '[aria-label="Run details"]',
    )!
    await act(async () => button.click())
    const sheet = document.querySelector('[role="dialog"]')!
    expect(sheet.textContent).toContain('recorded-model')
    expect(sheet.textContent).not.toContain('117')
    expect(
      sheet
        .querySelector('[data-slot="provider-logo-mask"] [aria-hidden]')
        ?.getAttribute('style'),
    ).toContain('openai.svg')
    expect(sheet.textContent).toContain('Use model default')
    expect(sheet.textContent).not.toContain('4096')
    // The sources of the newest answer, counted from the thread.
    const count = [...sheet.querySelectorAll('dt')].find(
      (term) => term.textContent === 'Returned references',
    )?.nextElementSibling
    expect(count?.textContent).toBe('2')
  })
})

it('copies a reply through the shared accessible action exactly once', async () => {
  props.transcript = thread([
    { id: 'reply-copy', role: 'assistant', content: 'Copy this answer' },
  ])
  await act(async () => root.render(<PreviewPane {...props} />))
  const copy = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Copy"]',
  )!
  await act(async () => copy.click())
  expect(copyToClipboardWithFeedback).toHaveBeenCalledOnce()
  expect(copyToClipboardWithFeedback).toHaveBeenCalledWith(
    'Copy this answer',
    expect.any(String),
    expect.any(String),
  )
})

describe('Studio test chat rendering', () => {
  const conversation: PreviewMessage[] = [
    { id: 'prologue-1', role: 'assistant', content: 'Opening' },
    { id: 'user-1', role: 'user', content: 'First question' },
    { id: 'preview-1', role: 'assistant', content: 'First answer' },
    { id: 'user-2', role: 'user', content: 'Second question' },
    { id: 'preview-2', role: 'assistant', content: 'Part' },
  ]
  const grow = (content: string) => (previous: PreviewMessage[]) =>
    previous.map((message) =>
      message.id === 'preview-2' ? { ...message, content } : message,
    )

  it('renders the answer being written, and not the pane, when a chunk arrives', async () => {
    props.transcript = thread(conversation)
    props.isStreaming = true
    props.status = 'streaming'
    await render()
    expect(rendered.answers).toEqual(['Opening', 'First answer', 'Part'])
    rendered.pane = 0
    rendered.answers.length = 0
    const rows = [...container.querySelectorAll('[data-message-id]')]
    await act(async () => props.transcript.setMessages(grow('Part two')))
    expect(rendered.answers).toEqual(['Part two'])
    expect(rendered.pane).toBe(0)
    // The rows are the same elements, not new ones.
    expect([...container.querySelectorAll('[data-message-id]')]).toEqual(rows)
    // Sources that arrive with a chunk do not render the pane either.
    await act(async () =>
      props.transcript.setMessages((previous) =>
        previous.map((message) =>
          message.id === 'preview-2'
            ? { ...message, references: [{ id: 'chunk-1', content: 'One' }] }
            : message,
        ),
      ),
    )
    expect(rendered.pane).toBe(0)
  })

  it('renders the composer, and neither the pane nor an answer, on a key press', async () => {
    props.transcript = thread(conversation)
    props.status = 'completed'
    await render()
    rendered.pane = 0
    rendered.answers.length = 0
    await type('hello again')
    expect(props.draft.getState()).toBe('hello again')
    expect(container.querySelector('textarea')!.value).toBe('hello again')
    expect(rendered.pane).toBe(0)
    expect(rendered.answers).toEqual([])
    await key()
    expect(props.handleSendPreviewMessage).toHaveBeenCalledWith('hello again')
  })

  it('anchors the newest question and marks the answer the reader stopped', async () => {
    const withPhase = (runPhase: PreviewMessage['runPhase']) =>
      conversation.map((message) =>
        message.id === 'preview-2' ? { ...message, runPhase } : message,
      )
    props.transcript = thread(withPhase('running'))
    props.handleStopOutput = vi.fn(() => {
      props.transcript.setMessages(withPhase('locallyStopped'))
    })
    props.isStreaming = true
    props.status = 'streaming'
    await render()
    expect(
      [...container.querySelectorAll('[data-turn-id]')].map((turn) =>
        turn.getAttribute('data-turn-id'),
      ),
    ).toEqual(['user-1', 'user-2'])
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Stop receiving"]')!
        .click(),
    )
    expect(props.handleStopOutput).toHaveBeenCalledOnce()
    props.isStreaming = false
    props.status = 'interrupted'
    await render()
    expect(
      [...container.querySelectorAll('[data-answer-phase]')].map((answer) =>
        answer.getAttribute('data-answer-phase'),
      ),
    ).toEqual(['completed', 'completed', 'locallyStopped'])
  })
})
