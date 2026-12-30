import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { agentAPI } from '@/api/agent'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { SessionDetailPane } from '../session-detail-pane'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import type { AgentSession } from '@/types/agent'
import { AgentLogStatus, type AgentLogParams } from '../../types'
import { SessionListPane, summarizeSessionPage } from '../session-list-pane'

const params: AgentLogParams = {
  canvas: 'canvas-1',
  status: AgentLogStatus.ALL,
  page: 1,
  pageSize: 12,
}
const sessions = [
  {
    id: 's1',
    name: 'Stored title',
    messages: [{ role: 'user', content: 'Question body' }],
    status: 'success',
    update_time: 2000,
    round: 2,
  },
  { id: 's2', messages: [], status: 'failed', update_time: 1000, round: 1 },
  { id: 's3', messages: [], status: 'running', update_time: 500 },
] as AgentSession[]
let root: Root
let container: HTMLDivElement

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function renderPane(
  overrides: Partial<Parameters<typeof SessionListPane>[0]> = {},
) {
  const onChange = vi.fn()
  await act(async () =>
    root.render(
      <SessionListPane
        params={params}
        pageSessions={sessions}
        sessions={sessions}
        total={40}
        isLoading={false}
        isError={false}
        isFiltered={false}
        onChange={onChange}
        onRetry={vi.fn()}
        onOpenExplore={vi.fn()}
        {...overrides}
      />,
    ),
  )
  return onChange
}

it('summarises only the current server page', () => {
  expect(summarizeSessionPage(sessions)).toEqual({ ok: 1, err: 1, run: 1 })
})

it('labels page-scoped counts and pages with the shared pager over the server total', async () => {
  const onChange = await renderPane()
  expect(container.querySelectorAll('li')).toHaveLength(3)
  expect(container.textContent).toContain('Stored title')
  expect(container.textContent).not.toContain('Question body')
  expect(container.textContent).toContain(
    'This page: 1 succeeded · 1 failed · 1 running',
  )
  expect(container.textContent).toContain('1–12 / 40')
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('button[aria-label="Next"]')!
      .click(),
  )
  expect(onChange).toHaveBeenCalledWith({ page: 2 })
  await act(async () =>
    container.querySelector<HTMLButtonElement>('li button')!.click(),
  )
  expect(onChange).toHaveBeenCalledWith({ sessionId: 's1' })
})

it('keeps the pager when a filter leaves no rows', async () => {
  await renderPane({ sessions: [], isFiltered: true })
  expect(container.textContent).toContain('No runs yet')
  expect(container.textContent).toContain(
    'Filters apply to all matching sessions.',
  )
  expect(container.textContent).toContain('1–12 / 40')
})

it('shows each stored reply with its own citations after traces expire, then clears the selection when switching sessions', async () => {
  stubChatDOM()
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const session = (id: string, files: string[]) =>
    ({
      id,
      name: id,
      messages: files.flatMap((file, i) => [
        { id: String(i), role: 'user', content: 'Question' },
        {
          id: String(i),
          role: 'assistant',
          content: 'Answer [ID:2]',
          reference: [
            {
              id: 'chunk-' + file,
              citation_id: '2',
              document_name: file + '.pdf',
              document_id: file,
              dataset_id: 'dataset',
              content: 'Passage from ' + file,
            },
          ],
        },
      ]),
    }) as AgentSession
  vi.spyOn(agentAPI, 'fetchSession')
    .mockResolvedValueOnce(session('first', ['April', 'May']))
    .mockResolvedValueOnce(session('next', ['June']))
  vi.spyOn(agentAPI, 'fetchTrace').mockResolvedValue([])
  const show = async (id: string) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={cache}>
          <MemoryRouter>
            <SessionDetailPane canvasId="canvas" sessionId={id} />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    )
  const sources = () =>
    [...container.querySelectorAll('sup > button')].map((node) =>
      node.getAttribute('aria-label'),
    )
  try {
    await show('first')
    await vi.waitFor(() =>
      expect(sources()).toEqual([
        'Citation 2: April.pdf',
        'Citation 2: May.pdf',
      ]),
    )
    await act(async () =>
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1].click(),
    )
    await vi.waitFor(() =>
      expect(
        container.querySelector('[aria-selected="true"]')?.textContent,
      ).toBe('Trace'),
    )
    await show('next')
    await vi.waitFor(() => expect(sources()).toEqual(['Citation 2: June.pdf']))
    expect(container.textContent).not.toContain('April')
  } finally {
    cache.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

it('renders a personal session summary without inventing telemetry', async () => {
  const rows = [{ id: 'mine', name: 'My session' }]
  const onChange = await renderPane({
    sessions: rows,
    pageSessions: rows,
    total: 1,
  })
  expect(container.textContent).toContain('My session')
  expect(container.textContent).not.toMatch(
    /succeeded|rounds|Warning|Duration/i,
  )
  await act(async () =>
    container.querySelector<HTMLButtonElement>('li button')!.click(),
  )
  expect(onChange).toHaveBeenCalledWith({ sessionId: 'mine' })
})
