import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { changeLanguage } from '@/locales/i18n'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { agentAPI } from '@/api/agent'
import { downloadCsvFile } from '@/lib/download'
import { toast } from '@/lib/toast'
import { AgentLogStatus } from '../../types'
import { useAgentLogExport } from '../use-agent-log-export'

vi.mock('@/api/agent', () => ({ agentAPI: { fetchSessions: vi.fn() } }))
vi.mock('@/lib/download', () => ({ downloadCsvFile: vi.fn() }))
vi.mock('@/lib/toast', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}))
const input = {
  canvasId: 'canvas',
  params: {
    user: 'alice',
    source: 'explore',
    status: AgentLogStatus.OK,
    from: '2026-03-03',
    to: '2026-03-08',
    keywords: 'invoice',
    page: 2,
    pageSize: 12,
  },
}
const session = {
  id: 'winner',
  status: 'success',
  exp_user_id: 'alice',
  source: 'explore',
  messages: [
    { role: 'user', content: 'my invoice' },
    { role: 'assistant', content: 'my answer' },
  ],
}

let root: Root
let host: HTMLDivElement
function ExportButton() {
  const { handleExport, isExporting } = useAgentLogExport()
  return (
    <button disabled={isExporting} onClick={() => void handleExport(input)}>
      Export
    </button>
  )
}
beforeEach(async () => {
  vi.clearAllMocks()
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  await changeLanguage('en-US')
  host = document.createElement('div')
  root = createRoot(host)
  await act(async () => root.render(<ExportButton />))
})
afterEach(async () => {
  await act(async () => root.unmount())
})
async function exportLogs() {
  const button = host.querySelector('button')!
  await act(async () => button.click())
  expect(button.disabled).toBe(false)
}

it('exports the exact user from full sessions instead of the explorer name-only response', async () => {
  vi.mocked(agentAPI.fetchSessions).mockResolvedValueOnce({
    total: 4,
    sessions: [
      session,
      {
        ...session,
        id: 'wrong-user',
        user_id: 'alice',
        exp_user_id: 'mallory',
      },
      { ...session, id: 'wrong-source', source: 'api' },
      { ...session, id: 'wrong-status', status: 'failed' },
    ],
  })
  await exportLogs()
  expect(agentAPI.fetchSessions).toHaveBeenCalledWith(
    'canvas',
    expect.objectContaining({
      exp_user_id: '',
      from_date: '2026-03-03',
      to_date: '2026-03-08',
      keywords: 'invoice',
    }),
    { allPages: true },
  )
  expect(downloadCsvFile).toHaveBeenCalledOnce()
  const csv = vi.mocked(downloadCsvFile).mock.calls[0][0]
  expect(csv).toContain('winner')
  expect(csv).toContain('User: my invoice\nAssistant: my answer')
  expect(csv).not.toContain('wrong-')
})

it('does not download partial or empty results and always releases the button', async () => {
  vi.mocked(agentAPI.fetchSessions)
    .mockRejectedValueOnce(new Error('broken page'))
    .mockResolvedValueOnce({
      total: 2,
      sessions: [
        session,
        { ...session, id: 'incomplete', messages: undefined, message_count: 2 },
      ],
    })
    .mockResolvedValueOnce({ total: 0, sessions: [] })
  for (let i = 0; i < 3; i++) {
    await exportLogs()
  }
  expect(toast.error).toHaveBeenCalledTimes(2)
  expect(toast.warning).toHaveBeenCalledOnce()
  expect(downloadCsvFile).not.toHaveBeenCalled()
})
