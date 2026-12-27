import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client-types'
import { setProductLanguage } from '@/locales/i18n'
import enAgent from '@/locales/en-US/agent'
import zhAgent from '@/locales/zh-CN/agent'
import {
  api,
  agentKeys,
  deferred,
  mountChat,
  resetAPI,
  session,
  stream,
  waitForState,
  type ChatHarness,
} from './explore-chat-test-harness'
const autoRead = vi.hoisted(() => ({ prepare: vi.fn(), read: vi.fn() }))
vi.mock('@/lib/auto-read', () => ({ prepareAutoRead: autoRead.prepare }))
let harness: ChatHarness
beforeEach(() => {
  resetAPI()
  autoRead.read.mockReset()
  autoRead.prepare.mockReset().mockReturnValue({ read: autoRead.read })
})
afterEach(async () => harness?.dispose())

for (const language of ['en-US', 'zh-CN'] as const) {
  for (const phase of ['create', 'run'] as const) {
    it(`${phase} refusal preserves typed feedback in ${language}`, async () => {
      await setProductLanguage(language)
      harness = await mountChat({
        id: phase === 'create' ? '' : 'A',
        isNew: phase === 'create',
      })
      if (phase === 'create')
        api.createSession.mockRejectedValueOnce(
          new APIError(403, 'grant_not_found', 'private detail'),
        )
      else
        api.runAgentSession.mockResolvedValueOnce(
          Response.json(
            {
              retcode: 104,
              data: false,
              error_code: 'grant_not_found',
              retmsg: 'private detail',
            },
            { status: 403 },
          ),
        )
      const run = await harness.start()
      await act(async () => run.pending)
      const expected = (language === 'en-US' ? enAgent : zhAgent).agent.runtime
        .authorization.grantRequired
      expect(harness.chat.lastError).toBe(expected)
      expect(
        harness.chat.rows
          .getMessages()
          .map((m) => m.content)
          .join(''),
      ).not.toContain('private')
      if (phase === 'create') expect(api.runAgentSession).not.toHaveBeenCalled()
    })
  }
}

it('reads aloud the answer of a Message that is set to, unless the run was stopped', async () => {
  harness = await mountChat({
    nodes: [{ id: 'message', data: { form: { auto_play: true } } }],
  })
  const ask = async (end: (body: ReturnType<typeof stream>) => unknown) => {
    const body = stream()
    api.runAgentSession.mockResolvedValueOnce(body.response)
    const run = await harness.start()
    await act(async () => {
      body.emit({ event: 'message', data: { content: 'answer' } })
      await end(body)
      await run.pending
    })
  }
  await ask(() => harness.chat.handleStop())
  expect(autoRead.prepare).toHaveBeenCalledTimes(1)
  expect(autoRead.read).not.toHaveBeenCalled()

  await ask((body) => {
    body.emit({ event: 'message_end', data: { auto_play: true } })
    body.done()
  })
  expect(autoRead.read).toHaveBeenCalledExactlyOnceWith(
    harness.chat.rows.getMessages().at(-1)!.id,
  )
})

function dsl(name: string, optional = true) {
  return {
    components: {
      begin: {
        obj: {
          component_name: 'Begin',
          params: {
            mode: 'task',
            inputs: {
              [name]: { name, type: 'line', optional, value: '' },
            },
          },
        },
        downstream: [],
        upstream: [],
      },
    },
    path: [],
    history: [],
  }
}

it('a cold draft waits for its task mode and required Begin input before any creation or run', async () => {
  const detail = deferred<unknown>()
  api.fetchAgent.mockReturnValueOnce(detail.promise)
  harness = await mountChat({ id: '', isNew: true })
  let refresh!: Promise<void>
  await act(async () => {
    refresh = harness.queryClient.resetQueries({
      queryKey: agentKeys.detail('canvas'),
    })
    await Promise.resolve()
  })
  await waitForState(() => expect(harness.chat.loadingSession).toBe(true))
  expect(harness.chat.canSend).toBe(false)
  await act(async () =>
    harness.chat.handleSendMessage({ content: 'early send' }),
  )
  expect(api.createSession).not.toHaveBeenCalled()
  expect(api.runAgentSession).not.toHaveBeenCalled()

  await act(async () => {
    detail.resolve({ id: 'canvas', dsl: dsl('required-input', false) })
    await refresh
  })
  await waitForState(() => expect(harness.chat.canSend).toBe(true))
  expect(harness.chat.isTaskMode).toBe(true)
  expect(harness.chat.beginInputs).toMatchObject([
    { key: 'required-input', optional: false },
  ])
  await act(async () => harness.chat.handleSendMessage({ content: '' }))
  expect(harness.chat.parameterDialogOpen).toBe(true)
  expect(api.createSession).not.toHaveBeenCalled()
  expect(api.runAgentSession).not.toHaveBeenCalled()

  api.createSession.mockResolvedValueOnce(session('created'))
  const body = stream()
  api.runAgentSession.mockResolvedValueOnce(body.response)
  let pending!: Promise<void>
  await act(async () => {
    pending = harness.chat.handleParametersOk(
      harness.chat.beginInputs.map((input) => ({
        ...input,
        value: 'task value',
      })),
    )
    await Promise.resolve()
  })
  await waitForState(() => expect(api.runAgentSession).toHaveBeenCalledOnce())
  expect(api.runAgentSession.mock.calls[0]?.[0].inputs).toMatchObject({
    'required-input': { value: 'task value', optional: false },
  })
  body.end()
  await act(async () => pending)
})

it('a failed cold draft blocks creation and execution until the Agent detail retry succeeds', async () => {
  await setProductLanguage('en-US')
  api.fetchAgent.mockRejectedValueOnce(new Error('private detail failed'))
  harness = await mountChat({ id: '', isNew: true })
  await act(async () =>
    harness.queryClient.resetQueries({ queryKey: agentKeys.detail('canvas') }),
  )
  await waitForState(() => expect(harness.chat.sessionError).toBe(true))
  expect(harness.chat.loadingSession).toBe(false)
  expect(harness.chat.canSend).toBe(false)
  expect(harness.chat.sourceError).toBe(
    enAgent.agent.explore.loadFailedDescription,
  )
  expect(harness.chat.sourceError).not.toContain('private')
  await act(async () => {
    await harness.chat.handleSendMessage({ content: 'blocked send' })
    await harness.chat.handleParametersOk([])
  })
  expect(api.createSession).not.toHaveBeenCalled()
  expect(api.runAgentSession).not.toHaveBeenCalled()

  api.fetchAgent.mockResolvedValueOnce({
    id: 'canvas',
    dsl: dsl('retry-input', false),
  })
  await act(async () => harness.chat.retrySource())
  await waitForState(() => expect(harness.chat.canSend).toBe(true))
  expect(harness.chat.sessionError).toBe(false)
  expect(harness.chat.isTaskMode).toBe(true)
  expect(harness.chat.beginInputs[0]?.key).toBe('retry-input')
})

it('published creation previews published inputs and passes mode only to creation', async () => {
  api.fetchVersions.mockResolvedValue([
    { id: 'pub', release: true, create_time: 2 },
    { id: 'draft', release: false, create_time: 3 },
  ])
  api.fetchVersion.mockResolvedValue({
    id: 'canvas',
    dsl: dsl('published-input'),
  })
  harness = await mountChat({ id: '', isNew: true, mode: 'published' })
  await waitForState(() => expect(harness.chat.canSend).toBe(true))
  expect(harness.chat.beginInputs.map((input) => input.key)).toEqual([
    'published-input',
  ])
  api.createSession.mockResolvedValueOnce(session('created'))
  const body = stream()
  api.runAgentSession.mockResolvedValueOnce(body.response)
  let pending!: Promise<void>
  await act(async () => {
    pending = harness.chat.handleParametersOk([])
    await Promise.resolve()
  })
  await waitForState(() => expect(api.runAgentSession).toHaveBeenCalled())
  // The stream remains open; no release override may accompany the new session ID.
  expect(api.createSession).toHaveBeenCalledWith('canvas', {
    name: expect.any(String),
    mode: 'published',
  })
  expect(api.runAgentSession.mock.calls[0]?.[0].release).toBeUndefined()
  expect(api.runAgentSession.mock.calls[0]?.[0].session_id).toBe('created')
  body.end()
  await act(async () => pending)
})
it('saved-session input definitions come from the session rather than today’s draft', async () => {
  harness = await mountChat({ cached: [] })
  api.fetchSession.mockResolvedValue({
    ...session('A'),
    dsl: dsl('original-input'),
  })
  await harness.queryClient.invalidateQueries({
    queryKey: agentKeys.session('canvas', 'A'),
  })
  await waitForState(() =>
    expect(harness.chat.beginInputs.map((input) => input.key)).toEqual([
      'original-input',
    ]),
  )
  expect(api.fetchVersions).not.toHaveBeenCalled()
})
it('missing published version blocks creation instead of falling back to draft', async () => {
  api.fetchVersions.mockResolvedValue([])
  harness = await mountChat({ id: '', isNew: true, mode: 'published' })
  await waitForState(() => expect(harness.chat.sessionError).toBe(true))
  expect(harness.chat.canSend).toBe(false)
  await act(async () => harness.chat.handleSendMessage({ content: 'hello' }))
  expect(api.createSession).not.toHaveBeenCalled()
})

it('displays generated document descriptors after the last stream frame without moving them to the next turn', async () => {
  harness = await mountChat()
  for (const downloads of [
    [{ doc_id: 'a', filename: 'report.txt', size: 6 }],
    [],
  ]) {
    const body = stream()
    api.runAgentSession.mockResolvedValueOnce(body.response)
    const run = await harness.start()
    await act(async () => {
      body.emit({ event: 'message', data: { content: 'answer' } })
      body.emit({ event: 'message_end', data: { downloads } })
      body.emit({
        event: 'workflow_finished',
        data: { outputs: { content: 'answer' } },
      })
      body.done()
      await run.pending
    })
    const messages = harness.chat.rows.getMessages()
    expect(messages.at(-1)?.files?.map((f) => f.doc_id) ?? []).toEqual(
      downloads.map((f) => f.doc_id),
    )
  }
  expect(
    harness.chat.rows
      .getMessages()
      .filter((m) => m.files?.length)
      .map((m) => m.files?.[0]?.name),
  ).toEqual(['report.txt'])
})
