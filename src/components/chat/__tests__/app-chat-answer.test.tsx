import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppChatAnswer } from '@/components/chat/app-chat-answer'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { setProductLanguage } from '@/locales/i18n'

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

it('historical content with an unknown outcome stays static without claiming completion', async () => {
  await act(async () =>
    root.render(
      <AppChatAnswer
        content="<think>Recorded reasoning</think>Historical answer"
        isStreaming={false}
        onViewReference={() => {}}
      />,
    ),
  )
  expect(
    host.querySelector('.message-parts')?.getAttribute('data-run-phase'),
  ).toBeNull()
  expect(host.querySelector('.markdown-content')?.textContent).toContain(
    'Historical answer',
  )
  expect(host.querySelector('.animate-spin')).toBeNull()
  expect(host.textContent).not.toMatch(/thinking complete|completed/i)
})

it('unknown empty historical content has no loading placeholder', async () => {
  await act(async () =>
    root.render(
      <AppChatAnswer
        content=""
        isStreaming={false}
        onViewReference={() => {}}
      />,
    ),
  )
  expect(
    host.querySelector('.message-parts')?.getAttribute('data-run-phase'),
  ).toBeNull()
  expect(host.textContent).toBe('')
})

it('an explicit failed phase overrides the streaming flag while retaining the partial answer', async () => {
  await act(async () =>
    root.render(
      <AppChatAnswer
        content="Partial answer"
        isStreaming
        runPhase="failed"
        onViewReference={() => {}}
      />,
    ),
  )
  expect(host.querySelector('[data-run-phase="failed"]')).not.toBeNull()
  expect(host.querySelector('.markdown-content')?.textContent).toContain(
    'Partial answer',
  )
})

it.each(['completed', 'failed', 'locallyStopped', 'interrupted'] as const)(
  'settles a truncated think block on %s without another content delta',
  async (phase) => {
    const content = '<think>Compare the source text'
    const view = (active: boolean) =>
      act(async () =>
        root.render(
          <>
            <AppChatAnswer
              messageId="history"
              content="<think>Prior note</think>Earlier answer"
              isStreaming={false}
              onViewReference={() => {}}
            />
            <AppChatAnswer
              messageId="current"
              content={content}
              isStreaming
              runPhase={active ? 'running' : phase}
              onViewReference={() => {}}
            />
          </>,
        ),
      )
    await view(true)
    expect(host.querySelectorAll('[data-reasoning="thinking"]')).toHaveLength(1)
    expect(
      host.querySelector('[data-reasoning="complete"] button')?.textContent,
    ).toBe('Thought')
    expect(host.querySelector('.text-shimmer')?.textContent).toBe('Thinking…')
    await view(false)
    expect(host.querySelector('[data-reasoning="thinking"]')).toBeNull()
    expect(host.querySelectorAll('[data-reasoning="complete"]')).toHaveLength(2)
    const current = host.querySelector('[data-run-phase="' + phase + '"]')!
    expect(
      current.querySelector('[data-reasoning] button')?.textContent,
    ).toMatch(/^Thought for \d+ seconds?$/)
    expect(current.querySelector('.text-shimmer')).toBeNull()
    expect(host.textContent).toContain('Earlier answer')
  },
)

it('omits an empty think block without removing answer text', async () => {
  await act(async () =>
    root.render(
      <AppChatAnswer
        content={'<think> \n</think>Sea level'}
        isStreaming={false}
        runPhase="completed"
        onViewReference={() => {}}
      />,
    ),
  )
  expect(host.querySelector('[data-reasoning]')).toBeNull()
  expect(host.textContent).toContain('Sea level')
})
