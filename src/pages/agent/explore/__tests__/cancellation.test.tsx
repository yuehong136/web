import { act } from 'react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { AgentRuntimeStatus } from '../../features/runtime-workbench/types'
import {
  api,
  mountChat,
  notifications,
  resetAPI,
  stream,
  type ChatHarness,
} from './explore-chat-test-harness'

let harness: ChatHarness
beforeEach(async () => {
  resetAPI()
  await setProductLanguage('en-US')
})
afterEach(async () => harness?.dispose())

it('stopping a stream with a task ID detaches the reader and preserves its visible output', async () => {
  harness = await mountChat()
  const body = stream()
  api.runAgentSession.mockResolvedValue(body.response)
  const run = await harness.start()
  await act(async () =>
    body.emit({
      event: 'message',
      task_id: 'current-task',
      message_id: 'different-message',
      data: { content: 'prefix' },
    }),
  )
  await act(async () => harness.chat.handleStop())
  expect(api.cancelTask).not.toHaveBeenCalled()
  expect(harness.chat.status).toBe(AgentRuntimeStatus.STOPPED)
  expect(harness.chat.rows.getMessages().at(-1)).toMatchObject({
    content: 'prefix',
    locallyStopped: true,
  })
  expect(harness.chat.lastError).toBe('Stopped receiving output for this run.')
  expect(notifications.error).not.toHaveBeenCalled()
  await act(async () => {
    body.fail(new DOMException('aborted', 'AbortError'))
    await run.pending
  })
  expect(harness.chat.lastError).toBe('Stopped receiving output for this run.')
  expect(body.cancel).toHaveBeenCalledOnce()
})

it('before-first-frame stop only detaches and repeated stop sends no request', async () => {
  harness = await mountChat()
  const body = stream()
  api.runAgentSession.mockResolvedValue(body.response)
  const run = await harness.start()
  await act(async () => {
    await harness.chat.handleStop()
    await harness.chat.handleStop()
  })
  expect(api.cancelTask).not.toHaveBeenCalled()
  expect(harness.chat.lastError).toBe('Stopped receiving output for this run.')
  await act(async () => run.pending)
  expect(body.cancel).toHaveBeenCalledTimes(1)
})

it('an aborted transport before the response only detaches local output', async () => {
  harness = await mountChat()
  api.runAgentSession.mockRejectedValueOnce(
    new DOMException('aborted', 'AbortError'),
  )
  const run = await harness.start()
  await act(async () => run.pending)
  expect(harness.chat.status).toBe(AgentRuntimeStatus.STOPPED)
  expect(harness.chat.lastError).toBe('Stopped receiving output for this run.')
  expect(harness.chat.rows.getMessages().at(-1)?.error).toBeUndefined()
  expect(api.cancelTask).not.toHaveBeenCalled()
  expect(notifications.error).not.toHaveBeenCalled()
})

it.each(['new-run', 'A-B-A'] as const)(
  'a detached stream cannot change the next run after %s',
  async (change) => {
    harness = await mountChat()
    const first = stream()
    api.runAgentSession.mockResolvedValueOnce(first.response)
    const run = await harness.start()
    await act(async () =>
      first.emit({
        event: 'message',
        task_id: 'old-task',
        data: { content: 'old' },
      }),
    )
    let stopped!: Promise<void>
    await act(async () => {
      stopped = harness.chat.handleStop()
      await Promise.resolve()
    })
    if (change === 'A-B-A') {
      await harness.select('B')
      await harness.select('A')
    }
    const next = stream()
    api.runAgentSession.mockResolvedValueOnce(next.response)
    const active = await harness.start('new')
    await act(async () => {
      expect(api.cancelTask).not.toHaveBeenCalled()
      await stopped
      first.end()
      await run.pending
    })
    expect(harness.chat.status).toBe(AgentRuntimeStatus.RUNNING)
    expect(harness.chat.lastError).toBeUndefined()
    expect(notifications.error).not.toHaveBeenCalled()
    await act(async () => {
      next.emit({ event: 'message_end', data: {} })
      next.done()
      await active.pending
    })
  },
)
