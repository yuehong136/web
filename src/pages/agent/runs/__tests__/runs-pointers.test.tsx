import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useDeleteAgent } from '@/hooks/use-agent-mutation'
import { createQueryClient } from '@/lib/query-client'
import RunHistoryNote from '@/pages/agents/components/run-history-note'
import RunsEntry from '../components/runs-entry'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('@/lib/toast', () => ({ toast }))

let root: Root
let container: HTMLDivElement
let answers: Record<string, () => Response>

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
async function show(content: ReactNode) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter>{content}</MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  answers = {}
  vi.stubGlobal('fetch', async (url: string) => {
    const { pathname } = new URL(url)
    const found = Object.keys(answers).find((one) => pathname.endsWith(one))
    return found ? answers[found]() : json({ detail: 'Not Found' }, 404)
  })
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('offers reliable runs only where one can be started', async () => {
  answers['/targets/a1'] = () =>
    json({ agent_id: 'a1', available: true, revision: 'v1' })
  await show(<RunsEntry agentId="a1" />)
  expect(container.querySelector('a')?.getAttribute('href')).toBe(
    '/agent/a1/runs',
  )
})

it.each([
  ['an older server', () => json({ detail: 'Not Found' }, 404)],
  [
    'the start page of the site',
    () =>
      new Response('<!doctype html>', {
        headers: { 'content-type': 'text/html' },
      }),
  ],
  [
    'an agent that is not included',
    () => json({ agent_id: 'a1', available: false, reason: 'not_enabled' }),
  ],
])('offers nothing for %s', async (_name, answer) => {
  answers['/targets/a1'] = answer
  answers['/runs'] = () => json({ runs: [], more: false })
  await show(
    <>
      <RunsEntry agentId="a1" />
      <RunHistoryNote agentId="a1" />
    </>,
  )
  expect(container.textContent).toBe('')
  expect(container.querySelector('a')).toBeNull()
})

it('says before a deletion that the runs go out of sight too', async () => {
  answers['/targets/a1'] = () =>
    json({ agent_id: 'a1', available: false, reason: 'not_accepting' })
  answers['/runs'] = () => json({ runs: [], more: false })
  await show(<RunHistoryNote agentId="a1" />)
  expect(container.textContent).toContain('可靠运行记录和动作清单')
})

it('says how many runs keep an agent from being deleted', async () => {
  answers['/agents/a1'] = () =>
    json({ retcode: 103, retmsg: 'x', data: { running: 2, unsettled: 1 } })
  let remove: (id: string) => Promise<unknown> = async () => undefined
  function Probe() {
    remove = useDeleteAgent().deleteAgent
    return null
  }
  await show(<Probe />)
  await act(async () => void (await remove('a1').catch(() => undefined)))
  expect(toast.error).toHaveBeenCalledWith(
    expect.stringMatching(/2 个可靠运行.*1 件动作/),
  )
  answers['/agents/a1'] = () => json({ retcode: 103, retmsg: 'x', data: null })
  await act(async () => void (await remove('a1').catch(() => undefined)))
  expect(toast.error).toHaveBeenLastCalledWith('项目删除失败，请重试。')
})
