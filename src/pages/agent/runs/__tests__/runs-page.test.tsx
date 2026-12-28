import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { STORAGE_KEYS } from '@/constants'
import { createQueryClient } from '@/lib/query-client'
import { AgentRunsPage } from '..'
import { FORM, RunServer } from './run-server'

let server: RunServer
let root: Root
let container: HTMLDivElement
let dialog: ReturnType<typeof stubNativeDialog>

const text = () => document.body.textContent
const button = (name: string) => {
  const found = [
    ...document.querySelectorAll<HTMLButtonElement>('button'),
  ].filter(
    (one) =>
      one.textContent.trim() === name ||
      one.getAttribute('aria-label') === name,
  )
  expect(found.length, `button ${name}`).toBeGreaterThan(0)
  return found.at(-1)!
}
const press = (element: HTMLElement) => act(async () => element.click())
async function shows(expected: string) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5))
      })
      expect(text()).toContain(expected)
    },
    { timeout: 4000 },
  )
}
const type = (element: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(element) as object,
      'value',
    )!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
const labelled = (name: string) => {
  const label = [...document.querySelectorAll('label')].find((one) =>
    one.textContent.startsWith(name),
  )
  return document.getElementById(label!.htmlFor) as HTMLInputElement
}

/** A new page, as after a reload: nothing is left but the address. */
async function open(path: string) {
  await act(async () => root.unmount())
  root = createRoot(container)
  const router = createMemoryRouter(
    [{ path: '/agent/:id/runs/:runId?', element: <AgentRunsPage /> }],
    { initialEntries: [path] },
  )
  const client = createQueryClient()
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  return router
}

beforeEach(() => {
  dialog = stubNativeDialog()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, 'token')
  server = new RunServer()
  vi.stubGlobal('fetch', server.fetch)
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  dialog.restore()
  localStorage.clear()
  vi.unstubAllGlobals()
})

async function start(message: string) {
  await shows('每次都是一个独立的运行')
  await type(document.querySelector('textarea')!, message)
}

it('starts one run however often the button is pressed', async () => {
  const router = await open('/agent/a1/runs')
  await start('Plan the trip')
  await act(async () => {
    button('开始运行').click()
    button('开始运行').click()
  })
  await shows('排队中')
  expect(server.runs.size).toBe(1)
  expect(router.state.location.pathname).toBe('/agent/a1/runs/run1')
})

it('finds the run again when the reply was lost', async () => {
  server.lose = 1
  const router = await open('/agent/a1/runs')
  await start('Plan the trip')
  await press(button('开始运行'))
  await vi.waitFor(() =>
    expect(router.state.location.pathname).toBe('/agent/a1/runs/run1'),
  )
  expect(server.runs.size).toBe(1)
  expect(server.count('POST', '/reservation-tickets')).toBe(1)
})

it('goes on after a reload without a new run, and shows the answer', async () => {
  const id = server.create('Plan the trip')
  server.write(id, 'run.started', { stage: 'graph' })
  await open(`/agent/a1/runs/${id}`)
  await shows('运行中')
  await open(`/agent/a1/runs/${id}`)
  await shows('运行中')
  await act(async () => server.finish(id, 'Take the train'))
  await shows('Take the train')
  await shows('已完成')
  expect(server.runs.size).toBe(1)
  expect(server.count('POST', '')).toBe(0)
})

it('asks for what is missing and keeps what was typed when sending fails', async () => {
  const id = server.create()
  server.write(id, 'interaction.required', { ...FORM })
  await open(`/agent/a1/runs/${id}`)
  await shows('需要你填写')
  await shows('Who is it for')
  await press(button('提交'))
  expect(text()).toContain('请填写这一项')
  expect(server.count('POST', '')).toBe(0)
  await type(labelled('Who is it for'), 'Ada')
  await type(labelled('Days'), 'three')
  await press(button('提交'))
  expect(text()).toContain('请填写数字')
  await type(labelled('Days'), '3')
  const online = server.fetch
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.includes('/request-keys'))
      return new Response('{"error":{"code":"RUN_CAPACITY_EXCEEDED"}}', {
        status: 429,
        headers: { 'content-type': 'application/json' },
      })
    return online(url, init)
  })
  await press(button('提交'))
  await shows('已达上限')
  expect(labelled('Who is it for').value).toBe('Ada')
  vi.stubGlobal('fetch', online)
  await press(button('提交'))
  await shows('排队中')
  const sent = server.requests.find((one) => one.path.includes('/interactions'))
  expect(sent?.body).toEqual({
    interaction_id: 'wait1',
    revision: 1,
    response: { 'UserFillUp:1': { who: 'Ada', days: 3, urgent: false } },
  })
  expect(text()).not.toContain('需要你填写')
})

it('says so when somebody else has answered', async () => {
  const id = server.create()
  const form = { type: 'line', optional: true } as const
  const forms = { 'UserFillUp:1': { who: form } }
  server.write(id, 'interaction.required', { ...FORM, forms })
  await open(`/agent/a1/runs/${id}`)
  await shows('需要你填写')
  // The other page was faster, and this one has not heard of it yet.
  server.run(id).waiting = null
  await press(button('提交'))
  await shows('别处已经提交过')
})

it('cancels after saying what cannot be undone', async () => {
  const id = server.create()
  server.write(id, 'run.started', { stage: 'graph' })
  server.run(id).actions.push({
    id: 'action1',
    operation: 'pay_invoice',
    sent: true,
    state: 'open',
    reference: null,
  })
  await open(`/agent/a1/runs/${id}`)
  await shows('pay_invoice')
  // Its answer is still on the way, so nothing is missing yet.
  expect(text()).not.toContain('没有拿到对方编号')
  await press(button('取消运行'))
  await shows('已经发出的 1 件动作不会撤回')
  await press(button('取消运行'))
  await shows('正在取消')
  expect(text()).not.toContain('已取消')
  await act(async () => {
    server.run(id).actions[0].state = 'unknown'
    server.write(id, 'run.interrupted', {
      code: 'outcome_unknown',
      actions: { applied: 0, not_applied: 0, unknown: 1 },
    })
  })
  await shows('不要直接再发起一次')
  expect(text()).toContain('结果待核对')
  expect(text()).toContain('没有拿到对方编号')
  expect(text()).not.toContain('已失败')
  expect(text()).not.toContain('重试')
})

it('never shows a lost connection as the end of the run', async () => {
  const id = server.create()
  server.write(id, 'run.started', { stage: 'graph' })
  await open(`/agent/a1/runs/${id}`)
  await shows('运行中')
  const online = server.fetch
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('Failed to fetch')
  })
  await act(async () => server.cut(id))
  await shows('正在重新连接')
  expect(text()).toContain('运行中')
  expect(text()).not.toContain('失败')
  vi.stubGlobal('fetch', online)
  await act(async () => server.finish(id, 'All good'))
  await shows('All good')
})

it('keeps what it shows when the session ends', async () => {
  const id = server.create()
  server.finish(id, 'First answer')
  const other = server.create('Second')
  server.write(other, 'run.started', { stage: 'graph' })
  await open(`/agent/a1/runs/${other}`)
  await shows('运行中')
  server.signedOut = true
  await act(async () => server.cut(other))
  await shows('登录已失效')
  expect(text()).toContain('运行中')
  expect(localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)).toBe('token')
})

it('says why an agent cannot run, and which node it is', async () => {
  server.target = {
    available: false,
    revision: 'v1',
    reason: 'component_not_supported',
    component_id: 'Retrieval:1',
  }
  await open('/agent/a1/runs')
  await shows('节点“Look things up”暂不支持')
  expect(document.querySelector('textarea')).toBeNull()
})

it('does not show a run under another agent', async () => {
  const id = server.create('Secret', 'a2')
  await open(`/agent/a1/runs/${id}`)
  await shows('看不到这个运行')
  await open('/agent/a1/runs/run99')
  await shows('看不到这个运行')
})
