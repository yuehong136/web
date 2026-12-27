import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { DataSourceLogsTable } from '../detail/logs-table'
import { DataSourceStatus, type IDataSourceLog } from '../types'

const log = (values: Partial<IDataSourceLog>) =>
  ({
    kb_name: 'Handbook',
    time_started: '2026-12-01T08:00:00Z',
    update_date: '2026-12-01T08:05:00Z',
    task_type: 'sync',
    ...values,
  }) as IDataSourceLog

let phone = true
let unmount = async () => {}

beforeEach(async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: phone && query === '(width < 48rem)',
    }),
  )
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  await changeLanguage('en-US')
})
afterEach(async () => {
  await unmount()
  vi.unstubAllGlobals()
})

const setPage = vi.fn()

async function render(values: object = {}) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  unmount = async () => {
    await act(async () => root.unmount())
    container.remove()
  }
  const state = {
    logs: [
      log({
        id: '1',
        status: DataSourceStatus.FAILED,
        error_msg: 'HTTP 403 for <b>ENG</b>',
      }),
      log({ id: '2', status: DataSourceStatus.RUNNING, task_type: 'prune' }),
      log({ id: '3', status: DataSourceStatus.SCHEDULED, refresh_freq: 5 }),
    ],
    total: 3,
    error: null,
    isPending: false,
    isPlaceholderData: false,
    pagination: { page: 1, pageSize: 10, total: 3 },
    setPage,
    ...values,
  } as unknown as Parameters<typeof DataSourceLogsTable>[0]['state']
  await act(async () => root.render(<DataSourceLogsTable state={state} />))
  return container
}

const toggles = (container: Element) =>
  container.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')

it('keeps status and result of a sync in view on a phone', async () => {
  phone = true
  const container = await render()
  expect(container.querySelector('table')).toBeNull()
  const list = container.querySelector('ul')!
  expect(list.getAttribute('aria-label')).toBeTruthy()
  const [failed, running] = list.querySelectorAll('li')
  expect(failed.textContent).toMatch(/^Handbook.*Failed.*isn’t allowed to read/)
  expect(running.textContent).toMatch(/^Handbook.*Running.*Removing documents/)
  // Two lines a row; only what went wrong gets one of its own.
  expect(failed.querySelectorAll('p')).toHaveLength(2)
  expect(running.querySelectorAll('p')).toHaveLength(1)

  const [first] = toggles(container)
  expect(first.textContent).toBe('Handbook')
  await act(async () => first.click())
  expect(first.getAttribute('aria-expanded')).toBe('true')
  expect(list.querySelector('pre')!.textContent).toBe('HTTP 403 for <b>ENG</b>')
})

it('stays a table on wide screens and unfolds what a run left', async () => {
  phone = false
  const container = await render()
  expect(container.querySelector('ul')).toBeNull()
  const rows = container.querySelectorAll('tbody tr')
  expect(rows).toHaveLength(3)
  expect(container.querySelectorAll('thead th')).toHaveLength(6)
  // The backend acceptance finds the two kinds of tasks by these cells.
  expect(
    [...rows].map((row) => row.querySelectorAll('td')[1].textContent),
  ).toEqual(['Sync', 'Prune', 'Sync'])

  // The scheduled run has nothing to unfold yet.
  expect(toggles(container)).toHaveLength(2)
  expect(container.querySelector('pre')).toBeNull()
  await act(async () => toggles(container)[0].click())
  expect(rows[0].querySelector('pre')!.textContent).toBe(
    'HTTP 403 for <b>ENG</b>',
  )
  expect(rows[0].querySelector('pre b')).toBeNull()
  expect(rows[0].textContent).toContain('Started at')
})

it.each([true, false])(
  'adds up the documents of all syncs up to a run (phone: %s)',
  async (onPhone) => {
    phone = onPhone
    const done = { status: DataSourceStatus.COMPLETED, new_docs_indexed: 0 }
    const container = await render({
      logs: [
        log({ ...done, id: '1', total_docs_indexed: 1284 }),
        // Pruning never moves the number, the server leaves it at 0.
        log({ ...done, id: '2', total_docs_indexed: 0, task_type: 'prune' }),
        log({ ...done, id: '3', total_docs_indexed: 0 }),
      ],
    })
    expect(container.textContent).not.toContain('1,284')
    for (const toggle of toggles(container))
      await act(async () => toggle.click())
    const facts = [...container.querySelectorAll('dl')].map((list) =>
      [...list.children].map((fact) => fact.textContent),
    )
    const label = 'Total documents synced'
    expect(facts[0]).toContain(`${label}1,284`)
    expect(facts[1].join()).not.toContain(label)
    expect(facts[2]).toContain(`${label}0`)
  },
)

it('says when the history did not load, with another try', async () => {
  const refetch = vi.fn()
  const container = await render({ logs: [], error: new Error(), refetch })
  expect(container.querySelector('[role="alert"]')).not.toBeNull()
  await act(async () => container.querySelector('button')!.click())
  expect(refetch).toHaveBeenCalledTimes(1)
})
