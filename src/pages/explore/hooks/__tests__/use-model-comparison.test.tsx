import { afterEach, expect, it, vi } from 'vitest'
import { conversationAPI } from '@/api/conversation'
import {
  comparisonModels,
  createComparison,
} from '@/pages/explore/hooks/model-comparison'

function options() {
  return comparisonModels(
    {
      Provider: {
        tags: '',
        llm: ['a', 'b', 'c', 'd'].map((name, i) => ({
          name,
          reference: `model-${name}`,
          type: 'chat',
          used_token: 0,
          available: i !== 3,
        })),
      },
    },
    'model-b',
  )
}
function frame(...events: unknown[]) {
  return new Response(
    events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''),
    { headers: { 'Content-Type': 'text/event-stream' } },
  )
}
const done = (answer: string) =>
  frame(
    { data: { answer: answer.slice(0, 2), final: false } },
    {
      data: {
        answer,
        final: true,
        reference: { chunks: [{ id: answer, content: answer }] },
      },
    },
    { data: true },
  )
const context = { chat_id: 'app', quote: true }
const draft = {
  text: 'first',
  files: [],
  internet: true,
  reasoning: 0 as const,
}
const delayed = () => {
  let send!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    send = resolve
  })
  return { send, promise }
}
afterEach(() => {
  vi.restoreAllMocks()
})

it('preselects the app model once, skips unavailable choices and asks two models in parallel', async () => {
  const models = options()
  expect(models.map((item) => item.reference)).toEqual([
    'model-b',
    'model-a',
    'model-c',
  ])
  const c = createComparison(models)
  const left = delayed(),
    right = delayed()
  const ask = vi
    .spyOn(conversationAPI, 'comparison')
    .mockReturnValueOnce(left.promise)
    .mockReturnValueOnce(right.promise)
  const file = {
    id: 'attachment',
    created_at: 1,
    extension: 'txt',
    name: 'brief.txt',
    size: 34,
    mime_type: 'text/plain',
    preview_url: 'data:sample',
  }
  c.configure(0, { temperature: 0, thinking: 'disabled' })
  c.configure(1, { temperature: 0.7, thinking: 'enabled' })
  expect(c.send({ ...draft, files: [file] }, context)).toBe(true)
  expect(c.send(draft, context)).toBe(false)
  expect(ask).toHaveBeenCalledTimes(2)
  const [a, b] = ask.mock.calls.map(([request]) => request)
  expect(a).toMatchObject({
    llm_id: 'model-b',
    temperature: 0,
    thinking: 'disabled',
    reasoning: 0,
    internet: true,
    quote: true,
  })
  expect(b).toMatchObject({
    llm_id: 'model-a',
    temperature: 0.7,
    thinking: 'enabled',
  })
  expect(a.messages).toEqual(b.messages)
  file.id = 'changed-after-send'
  context.quote = false
  expect(a.messages[0].files?.[0]).toMatchObject({
    id: 'attachment',
    preview_url: null,
  })
  const answer = (index: number) => c.store.getState().turns[0].answers[index]!
  right.send(done('right'))
  await vi.waitFor(() => expect(answer(1).phase).toBe('completed'))
  expect(answer(0).phase).toBe('running')
  c.stop(0)
  expect(ask.mock.calls[0][1].signal.aborted).toBe(true)
  expect(ask.mock.calls[1][1].signal.aborted).toBe(false)
  expect(answer(0).phase).toBe('locallyStopped')
  c.configure(0, { temperature: 0.5 })
  ask.mockResolvedValueOnce(done('left'))
  c.replay(0, 0)
  c.replay(0, 0)
  expect(ask).toHaveBeenCalledTimes(3)
  expect(ask.mock.calls[2][0]).toEqual(a)
  expect(a.quote).toBe(true)
  await vi.waitFor(() => expect(answer(0).phase).toBe('completed'))
  left.send(done('late stale answer'))
  await left.promise
  expect(answer(0).output.references[0].id).toBe('left')
  expect(answer(1).output.references[0].id).toBe('right')
  expect(answer(0).output.id).not.toBe(answer(1).output.id)
  expect(ask.mock.calls[2][0].messages[0].files?.[0].id).toBe('attachment')
  ask
    .mockResolvedValueOnce(done('left again'))
    .mockResolvedValueOnce(done('right again'))
  c.send({ ...draft, text: 'second' }, context)
  for (const [index, content] of ['left', 'right'].entries()) {
    expect(ask.mock.calls[index + 3][0].messages.map((m) => m.content)).toEqual(
      ['first', content, 'second'],
    )
  }
  expect(ask.mock.calls[3][0].temperature).toBe(0.5)
  expect(ask.mock.calls[4][0].temperature).toBe(0.7)
  context.quote = true
  await vi.waitFor(() =>
    expect(c.store.getState().turns[1].answers[0]?.phase).toBe('completed'),
  )
})

it('keeps a successful answer and sources on failed or stopped regeneration, then replaces that answer only', async () => {
  const c = createComparison(options())
  const ask = vi
    .spyOn(conversationAPI, 'comparison')
    .mockResolvedValueOnce(done('A'))
    .mockResolvedValueOnce(done('B'))
  const turns = () => c.store.getState().turns
  c.send(draft, context)
  await vi.waitFor(() => expect(turns()[0].answers[0]?.phase).toBe('completed'))
  const saved = turns()[0].answers[0]?.output
  const sibling = turns()[0].answers[1]
  ask.mockResolvedValueOnce(
    frame(
      { data: { answer: 'partial' } },
      { code: 500, message: 'private', data: null },
    ),
  )
  c.replay(0, 0)
  await vi.waitFor(() => expect(turns()[0].answers[0]?.phase).toBe('failed'))
  expect(turns()[0].answers[0]?.output).toBe(saved)
  expect(turns()[0].answers[1]).toBe(sibling)
  ask.mockResolvedValueOnce(
    frame({ data: { answer: 'lost terminal', final: true } }),
  )
  c.replay(0, 0)
  await vi.waitFor(() =>
    expect(turns()[0].answers[0]?.phase).toBe('interrupted'),
  )
  expect(turns()[0].answers[0]?.output).toBe(saved)
  const stopped = delayed()
  ask.mockReturnValueOnce(stopped.promise)
  c.replay(0, 0)
  c.stop(0)
  expect(turns()[0].answers[0]?.output).toBe(saved)
  stopped.send(done('late'))
  ask.mockResolvedValueOnce(done('A2'))
  c.replay(0, 0)
  await vi.waitFor(() =>
    expect(turns()[0].answers[0]?.output.content).toBe('A2'),
  )
  expect(turns()[0].answers[0]?.output.references[0].id).toBe('A2')
  expect(turns()[0].answers[1]).toBe(sibling)
  c.setFocus(0)
  ask.mockResolvedValueOnce(done('focused'))
  c.send({ ...draft, text: 'only A' }, context)
  expect(
    ask.mock.calls[6][0].messages.map((message) => message.content),
  ).toEqual(['first', 'A2', 'only A'])
  await vi.waitFor(() => expect(turns()[1].answers[0]?.phase).toBe('completed'))
  expect(turns()[1].answers[1]).toBeUndefined()
  c.replay(0, 0)
  expect(ask).toHaveBeenCalledTimes(7)
  c.setFocus()
  ask
    .mockResolvedValueOnce(done('end left'))
    .mockResolvedValueOnce(done('end right'))
  c.send({ ...draft, text: 'both' }, context)
  expect(
    ask.mock.calls[7][0].messages.map((message) => message.content),
  ).toEqual(['first', 'A2', 'only A', 'focused', 'both'])
  expect(
    ask.mock.calls[8][0].messages.map((message) => message.content),
  ).toEqual(['first', 'B', 'both'])
  c.cancel()
})

it('only successful replies become context and model changes start a fresh column', async () => {
  const c = createComparison(options())
  const ask = vi
    .spyOn(conversationAPI, 'comparison')
    .mockResolvedValueOnce(done('only A'))
    .mockResolvedValueOnce(frame({ code: 500, data: null }))
  c.send(draft, context)
  await vi.waitFor(() =>
    expect(c.store.getState().turns[0].answers[1]?.phase).toBe('failed'),
  )
  c.setFocus(1)
  expect(c.store.getState().focus).toBeUndefined()
  c.choose(0, options()[2])
  c.choose(0, options()[0])
  c.replay(0, 0)
  expect(ask).toHaveBeenCalledTimes(2)
  c.choose(2, options()[2])
  const streams = Array.from({ length: 3 }, delayed)
  streams.forEach((stream) => ask.mockReturnValueOnce(stream.promise))
  c.send({ ...draft, text: 'new' }, context)
  expect(ask).toHaveBeenCalledTimes(5)
  for (const [request] of ask.mock.calls.slice(2))
    expect(request.messages).toHaveLength(1)
  c.cancel()
  for (const [, options] of ask.mock.calls.slice(2))
    expect(options.signal.aborted).toBe(true)
  streams.forEach((stream) => stream.send(done('stale')))
  await Promise.all(streams.map((stream) => stream.promise))
  expect(c.store.getState().turns[1].answers[1]?.saved).toBeUndefined()
})

it('removes the third branch, remapping later retries and clearing old private history', async () => {
  const c = createComparison(options())
  const state = c.store.getState
  const ask = vi
    .spyOn(conversationAPI, 'comparison')
    .mockImplementation(async ({ llm_id }) => done(llm_id))
  c.choose(2, options()[2])
  c.configure(0, { temperature: 0 })
  c.configure(1, { thinking: 'enabled' })
  c.send(draft, context)
  c.remove(2)
  expect(state().columns).toHaveLength(3)
  await vi.waitFor(() =>
    expect(state().turns[0].answers[2]?.phase).toBe('completed'),
  )
  c.setFocus(2)
  c.send({ ...draft, text: 'only C' }, context)
  await vi.waitFor(() =>
    expect(state().turns[1].answers[2]?.saved).toBeTruthy(),
  )
  c.setFocus()
  c.send({ ...draft, text: 'group' }, context)
  await vi.waitFor(() =>
    expect(state().turns[2].answers[2]?.saved).toBeTruthy(),
  )
  c.setFocus(2)
  const before = state()
  c.remove(2)
  expect(state().focus).toBeUndefined()
  expect(state().columns).toEqual(before.columns.slice(0, 2))
  expect(state().turns.map((t) => t.question.content)).toEqual([
    'first',
    'group',
  ])
  expect(state().turns.every((t) => !t.answers[2])).toBe(true)
  expect(state().turns[1].answers[1]).toBe(before.turns[2].answers[1])
  c.replay(2, 1)
  c.replay(0, 2)
  expect(ask).toHaveBeenCalledTimes(7)
  c.replay(0, 1)
  expect(ask.mock.calls[7][0]).toEqual(ask.mock.calls[4][0])
  await vi.waitFor(() =>
    expect(state().turns[1].answers[0]?.phase).toBe('completed'),
  )
  c.choose(2, options()[2])
  expect(state().columns[2].branch).not.toBe(before.columns[2].branch)
  c.send({ ...draft, text: 'fresh' }, context)
  expect(ask.mock.calls.at(-1)![0].messages.map((m) => m.content)).toEqual([
    'fresh',
  ])
  c.cancel()
})

it('starts on the saved registry ID even when names collide and inventory arrives late', () => {
  const first = 'a'.repeat(32),
    second = 'b'.repeat(32)
  const llm = [first, second].map((id, i) => ({
    id,
    name: 'custom@v2',
    instance_name: i ? 'server@west' : 'server@east',
    type: 'chat' as const,
    used_token: 0,
    available: true,
  }))
  const providers = { Vendor: { tags: '', llm } }
  const models = comparisonModels(providers, second)
  const c = createComparison([])
  c.initialize(models.slice(0, 1))
  expect(c.store.getState().columns).toEqual([])
  c.initialize(models)
  const original = c.store.getState().columns
  expect(original.map((col) => col.model.reference)).toEqual([second, first])
  c.initialize(comparisonModels(providers, first))
  expect(c.store.getState().columns).toBe(original)
  llm[1].available = false
  expect(comparisonModels(providers, second).map((m) => m.reference)).toEqual([
    first,
  ])
})

it.each([0, 1])(
  'keeps branch identity when column %i disappears, then stops and replays a sole survivor',
  async (index) => {
    const models = options()
    const c = createComparison(models)
    const state = c.store.getState
    const ask = vi
      .spyOn(conversationAPI, 'comparison')
      .mockImplementation(async ({ llm_id }) => done('Reply ' + llm_id))
    const waitFor = (row: number, slot: number) =>
      vi.waitFor(() =>
        expect(state().turns[row].answers[slot]?.phase).toBe('completed'),
      )
    c.choose(2, models[2])
    c.configure(2, { temperature: 0, thinking: 'disabled' })
    c.send(draft, context)
    await waitFor(0, 2)
    const survivor = state().columns[2]
    const branch = state().columns[index].branch
    c.setFocus(index)
    c.send({ ...draft, text: 'removed private' }, context)
    await waitFor(1, index)
    c.setFocus(2)
    c.send({ ...draft, text: 'survivor only' }, context)
    await waitFor(2, 2)
    const original = ask.mock.calls.at(-1)![0]
    expect(c.remove(index)).toBe(true)
    expect(state().focus).toBe(1)
    expect(state().columns[1]).toBe(survivor)
    expect(state().turns.map((t) => t.question.content)).toEqual([
      'first',
      'survivor only',
    ])
    expect(c.latest(1, 1)).toBe(true)
    c.replay(1, 1)
    expect(ask.mock.calls.at(-1)![0]).toEqual(original)
    await waitFor(1, 1)
    expect(c.remove(0)).toBe(true)
    expect(state().columns).toEqual([survivor])
    expect(state().focus).toBeUndefined()
    expect(c.remove(0)).toBe(false)
    c.initialize(models)
    expect(state().columns).toEqual([survivor])
    const late = delayed()
    ask.mockReturnValueOnce(late.promise)
    const file = {
      id: 'attachment',
      created_at: 1,
      extension: 'txt',
      name: 'brief.txt',
      size: 34,
      mime_type: 'text/plain',
      preview_url: 'data:preview',
    }
    expect(c.send({ ...draft, text: 'only C', files: [file] }, context)).toBe(
      true,
    )
    const [request, run] = ask.mock.calls.at(-1)!
    expect(request.messages.map((row) => row.content)).toEqual([
      'first',
      'Reply model-c',
      'survivor only',
      'Reply model-c',
      'only C',
    ])
    expect(request).toMatchObject({
      llm_id: 'model-c',
      temperature: 0,
      thinking: 'disabled',
      reasoning: 0,
    })
    expect(request.messages.at(-1)?.files).toEqual([
      { ...file, preview_url: null },
    ])
    c.stop(0)
    expect(run?.signal?.aborted).toBe(true)
    expect(state().turns[2].answers[0]?.phase).toBe('locallyStopped')
    c.replay(0, 2)
    expect(ask.mock.calls.at(-1)![0]).toEqual(request)
    late.send(done('late'))
    await waitFor(2, 0)
    expect(state().turns[2].answers[0]?.saved?.content).toBe('Reply model-c')
    c.choose(1, models[index])
    expect(state().columns[1].branch).not.toBe(branch)
    c.send({ ...draft, text: 'together' }, context)
    expect(
      ask.mock.calls.at(-1)![0].messages.map((row) => row.content),
    ).toEqual(['together'])
    expect(
      ask.mock.calls.at(-2)![0].messages.map((row) => row.content),
    ).toEqual([
      'first',
      'Reply model-c',
      'survivor only',
      'Reply model-c',
      'only C',
      'Reply model-c',
      'together',
    ])
    c.cancel()
  },
)
