import { act } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { createQueryClient } from '@/lib/query-client'
import { toast } from '@/lib/toast'
import i18n from '@/locales/i18n'
import { resetDraft, savedGraph } from '../../draft'
import { usePublishAgent } from '../use-publish-agent'

const { setAgent } = vi.hoisted(() => ({ setAgent: vi.fn() }))
vi.mock('@/api/agent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/agent')>()
  return {
    ...actual,
    agentAPI: {
      ...actual.agentAPI,
      setAgent,
      fetchAgent: () => new Promise(() => undefined),
    },
  }
})
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const view = createReactHarness()

function Editor({ readToken }: { readToken?: () => Promise<string> }) {
  const { publish, shareToken } = usePublishAgent({
    id: 'agent-1',
    title: 'Desk',
    readToken,
  })
  return (
    <button type="button" onClick={() => void publish('')}>
      {shareToken}
    </button>
  )
}
const publish = async (readToken?: () => Promise<string>) => {
  await view.render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/agent/agent-1']}>
        <Routes>
          <Route path="/agent/:id" element={<Editor readToken={readToken} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const button = document.querySelector('button')!
  await act(async () => button.click())
  await act(async () => new Promise((done) => setTimeout(done)))
  return button.textContent
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  savedGraph.current = { id: 'agent-1', nodes: [], edges: [] }
  setAgent.mockReset()
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
})
afterEach(async () => {
  await view.cleanup()
  resetDraft()
  vi.unstubAllGlobals()
})

it('says once that publishing failed', async () => {
  setAgent.mockRejectedValue(new Error('offline'))
  await publish()
  expect(setAgent).toHaveBeenCalledOnce()
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(
    i18n.t('agent.editor.publishSaveFailed'),
  )
  expect(toast.success).not.toHaveBeenCalled()
})

it('says once that it is out, with the token of the link to hand on', async () => {
  setAgent.mockImplementation(async (sent) => sent)
  const token = await publish(async () => 'public')
  expect(setAgent.mock.calls[0][0].release).toBe(true)
  expect(toast.success).toHaveBeenCalledExactlyOnceWith(
    i18n.t('agent.editor.publishSuccess'),
  )
  expect(token).toBe('public')
})

it('has no token where no link may be handed on', async () => {
  setAgent.mockImplementation(async (sent) => sent)
  expect(await publish()).toBe('')
  expect(toast.success).toHaveBeenCalledOnce()
})
