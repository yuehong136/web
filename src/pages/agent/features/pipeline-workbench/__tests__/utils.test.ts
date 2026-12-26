import assert from 'node:assert/strict'
import test from 'node:test'
import type { AgentTraceItem } from '@/types/agent'
import { PipelineRuntimeStatus, PipelineWorkbenchView } from '../types'
import {
  buildPipelineInputObject,
  buildPipelineSummary,
  buildPipelineResultPath,
  extractMessageIdFromPayload,
  findFirstPipelineRunFile,
  findLastFailureMessage,
  findPipelineEndOutput,
  isPipelineCompleted,
  pipelineTraceStatus,
  isPipelineEndOutputEmpty,
  resolvePipelineRunMessageId,
} from '../utils'

const encoder = new TextEncoder()

const baseTrace = (partial: Partial<AgentTraceItem>): AgentTraceItem => ({
  component_id: '',
  component_name: '',
  status: 'unknown',
  ...partial,
})

const sseResponse = (chunks: string[]): Response => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })

  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

test('isPipelineCompleted is false until END node carries trace messages', () => {
  assert.equal(isPipelineCompleted(undefined), false)
  assert.equal(isPipelineCompleted([]), false)
  assert.equal(
    isPipelineCompleted([
      baseTrace({ component_id: 'parser_0', status: 'success' }),
      baseTrace({ component_id: 'END', trace: [{ message: '' }] }),
    ]),
    false,
  )

  assert.equal(
    isPipelineCompleted([
      baseTrace({ component_id: 'parser_0', status: 'success' }),
      baseTrace({
        component_id: 'END',
        trace: [{ message: '{"chunks":[1,2]}' }],
      }),
    ]),
    true,
  )
})

test('findPipelineEndOutput parses END trace JSON message and falls back to raw', () => {
  assert.equal(findPipelineEndOutput(undefined), undefined)

  const parsed = findPipelineEndOutput([
    baseTrace({
      component_id: 'END',
      trace: [{ message: '{"chunks":[1,2]}' }],
    }),
  ])
  assert.deepEqual(parsed, { chunks: [1, 2] })

  const fallback = findPipelineEndOutput([
    baseTrace({
      component_id: 'END',
      trace: [{ message: 'plain text result' }],
    }),
  ])
  assert.equal(fallback, 'plain text result')
})

test('isPipelineEndOutputEmpty is true when no END message is present', () => {
  assert.equal(isPipelineEndOutputEmpty(undefined), true)
  assert.equal(isPipelineEndOutputEmpty([]), true)
  assert.equal(
    isPipelineEndOutputEmpty([baseTrace({ component_id: 'END', trace: [] })]),
    true,
  )
  assert.equal(
    isPipelineEndOutputEmpty([
      baseTrace({
        component_id: 'END',
        trace: [{ message: '{"a":1}' }],
      }),
    ]),
    false,
  )
})

test('isPipelineEndOutputEmpty distinguishes missing values from valid JSON', () => {
  for (const [message, empty] of [
    ['null', true],
    ['""', true],
    ['0', false],
    ['false', false],
    ['[]', false],
    ['{}', false],
  ] as const) {
    const trace = [baseTrace({ component_id: 'END', trace: [{ message }] })]
    assert.equal(isPipelineEndOutputEmpty(trace), empty, message)
  }
})

test('findLastFailureMessage extracts the latest failure for the error rail', () => {
  assert.equal(findLastFailureMessage(undefined), undefined)
  assert.equal(
    findLastFailureMessage([
      baseTrace({ component_id: 'parser_0', status: 'success' }),
    ]),
    undefined,
  )
  assert.equal(
    findLastFailureMessage([
      baseTrace({
        component_id: 'splitter_0',
        status: 'fail',
        message: 'split error',
      }),
      baseTrace({
        component_id: 'extractor_0',
        status: 'failed',
        trace: [{ message: 'extractor failed' }],
      }),
    ]),
    'extractor failed',
  )
})

test('extractMessageIdFromPayload reads ragflow message_id envelopes', () => {
  assert.equal(extractMessageIdFromPayload(undefined), undefined)
  assert.equal(
    extractMessageIdFromPayload({ retcode: 0, data: { message_id: 'm-1' } }),
    'm-1',
  )
  assert.equal(
    extractMessageIdFromPayload({ message_id: 'top-level' }),
    'top-level',
  )
})

test('resolvePipelineRunMessageId reads JSON dataflow start responses', async () => {
  const response = new Response(
    JSON.stringify({
      retcode: 0,
      retmsg: 'success',
      data: { message_id: 'json-message-id' },
    }),
    {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    },
  )

  assert.equal(await resolvePipelineRunMessageId(response), 'json-message-id')
})

test('resolvePipelineRunMessageId keeps SSE start response compatibility', async () => {
  assert.equal(
    await resolvePipelineRunMessageId(
      sseResponse(['data: {"data":{"message_id":"sse-message-id"}}\n\n']),
    ),
    'sse-message-id',
  )
})

test(
  'Dataflow finds the first wrapped task ID and drains through DONE',
  { timeout: 3000 },
  async () => {
    let source!: ReadableStreamDefaultController<Uint8Array>
    const cancelled = Promise.withResolvers<void>()
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          source = controller
        },
        cancel() {
          cancelled.resolve()
        },
      }),
      { headers: { 'Content-Type': 'text/event-stream' } },
    )
    source.enqueue(
      encoder.encode(
        'data:\n\ndata:     \n\ndata: data: {"data":{"message_id":"task-1"}}\n\n',
      ),
    )
    assert.equal(await resolvePipelineRunMessageId(response), 'task-1')
    source.enqueue(encoder.encode('data: data: [DONE]\n\n'))
    await cancelled.promise
    assert.equal(
      await resolvePipelineRunMessageId(
        sseResponse([
          'data: [DONE]\n\n',
          'data: {"message_id":"after-done"}\n\n',
        ]),
      ),
      undefined,
    )
  },
)

test('resolvePipelineRunMessageId surfaces backend JSON errors', async () => {
  const response = new Response(JSON.stringify({ retmsg: 'Pipeline 不存在' }), {
    status: 404,
    statusText: 'Not Found',
    headers: { 'Content-Type': 'application/json' },
  })

  await assert.rejects(resolvePipelineRunMessageId(response), /Pipeline 不存在/)
})

test('buildPipelineInputObject keeps non-key fields and drops missing keys', () => {
  const result = buildPipelineInputObject([
    {
      key: 'doc',
      type: 'file',
      name: '文档',
      value: [{ id: 'file-1' }] as unknown,
    },
    {
      type: 'file',
      name: '无 key 字段',
      value: 'should be skipped',
    } as Record<string, unknown>,
  ])

  assert.deepEqual(Object.keys(result), ['doc'])
  assert.deepEqual(result.doc, {
    type: 'file',
    name: '文档',
    value: [{ id: 'file-1' }],
  })
})

test('buildPipelineSummary keeps the rail snapshot shape stable', () => {
  const summary = buildPipelineSummary({
    status: PipelineRuntimeStatus.SUCCESS,
    currentView: PipelineWorkbenchView.OUTPUT,
    messageCount: 4,
    hasLogs: true,
    outputAvailable: true,
    lastRunAt: 999,
    lastMessageId: 'message-1',
    lastTaskId: 'task-1',
    lastError: undefined,
    uploadedFile: { id: 'doc-1', name: 'sample.pdf' },
    resultPath: '/dataflow-result?id=message-1',
  })

  assert.deepEqual(summary, {
    status: PipelineRuntimeStatus.SUCCESS,
    currentView: PipelineWorkbenchView.OUTPUT,
    messageCount: 4,
    hasLogs: true,
    outputAvailable: true,
    lastRunAt: 999,
    lastMessageId: 'message-1',
    lastTaskId: 'task-1',
    lastError: undefined,
    uploadedFile: { id: 'doc-1', name: 'sample.pdf' },
    resultPath: '/dataflow-result?id=message-1',
  })
})

test('findFirstPipelineRunFile extracts the first uploaded file payload', () => {
  assert.equal(findFirstPipelineRunFile([]), undefined)
  assert.deepEqual(
    findFirstPipelineRunFile([
      { key: 'note', value: 'hello' },
      {
        key: 'doc',
        value: [{ id: 'doc-1', name: 'sample.pdf', extension: 'pdf' }],
      },
    ]),
    { id: 'doc-1', name: 'sample.pdf', extension: 'pdf' },
  )
})

test('buildPipelineResultPath keeps the ragflow-compatible result query shape', () => {
  assert.equal(
    buildPipelineResultPath({
      agentId: 'agent-1',
      messageId: 'message-1',
      file: undefined,
    }),
    undefined,
  )

  assert.equal(
    buildPipelineResultPath({
      agentId: 'agent-1',
      agentTitle: 'Ingestion Pipeline',
      messageId: 'message-1',
      file: {
        id: 'doc-1',
        name: 'sample.pdf',
        extension: 'pdf',
        created_by: 'user-1',
      },
    }),
    '/dataflow-result?id=message-1&agent_id=agent-1&doc_id=doc-1&type=dataflow&is_read_only=true&agent_title=Ingestion+Pipeline&created_by=user-1&extension=pdf',
  )
})

test('new dataflow DSL keeps File, parser defaults and independent HTML settings after save', async () => {
  const { buildInitialDsl, buildInitialGraph, deserializeDslToGraph } =
    await import('../../../operators/serializers')
  const { AgentCanvasType } = await import('@/types/agent')
  const { FileId, initialFileValues } = await import('../../../constant')
  const graph = buildInitialGraph(AgentCanvasType.PIPELINE)
  assert.deepEqual(graph.nodes[0]?.data.form, initialFileValues)
  const dsl = buildInitialDsl(AgentCanvasType.PIPELINE)
  assert.deepEqual(dsl.components?.[FileId]?.downstream, ['Parser:initial'])
  const params = dsl.components?.['Parser:initial']?.obj.params
  assert.ok(params && !('setups' in params))
  const { outputs, ...families } = params
  assert.ok(outputs)
  const setups = families as Record<
    string,
    { output_format: string; suffix: string[] }
  >
  assert.equal(Object.keys(setups).length, 10)
  assert.deepEqual(setups.html?.suffix, ['htm', 'html'])
  assert.equal(setups.html?.output_format, 'json')
  assert.equal(setups.spreadsheet?.output_format, 'html')
  assert.ok(setups['text&code']?.suffix.includes('txt'))
  const reloaded = deserializeDslToGraph(JSON.parse(JSON.stringify(dsl)))
  const form = reloaded.graph.nodes[1]?.data.form as Record<string, unknown>
  const saved = form.setups as {
    fileFormat: string
    suffix: string[]
  }[]
  const html = saved.find((s) => s.fileFormat === 'html')
  assert.deepEqual(html?.suffix, ['htm', 'html'])
  html!.suffix.pop()
  assert.deepEqual(setups.html?.suffix, ['htm', 'html'])
  assert.deepEqual(buildInitialGraph(AgentCanvasType.PIPELINE), graph)
})

test('JSON and SSE stop on failure even with an ID and a later success marker', async () => {
  for (const body of [
    { code: 109, data: { message_id: 'wrong' } },
    { retcode: 100, message_id: 'wrong' },
    { retcode: 0, data: false, message_id: 'wrong' },
    { code: 0, data: { code: 1, message_id: 'wrong' } },
    { event: 'error', message: 'denied' },
    { event: 'workflow_finished', data: { status: 'failed' } },
  ]) {
    await assert.rejects(resolvePipelineRunMessageId(Response.json(body)))
    const ids: string[] = []
    await assert.rejects(
      resolvePipelineRunMessageId(
        sseResponse([
          'data: data: {"message_id":"  ","data":{"message_id":" first "}}\r\n\r\n',
          'data: {"message_id":"second"}\n\n',
          `data: ${JSON.stringify(body)}\n\ndata: [DONE]\n\n`,
        ]),
        {
          signal: new AbortController().signal,
          onMessageId: (id) => ids.push(id),
        },
      ),
    )
    assert.deepEqual(ids, ['first'])
  }
})

test('a single reader drains fragmented double data through DONE and ignores later events', async () => {
  const response = sseResponse([
    'data: da',
    'ta: {"message_id":"first"}\n\n',
    'data: {"message_id":"later"}\n\ndata: data: [DONE]\n\ndata: {"event":"error"}\n\n',
  ])
  response.clone = () => {
    throw new Error('cloned stream')
  }
  const ids: string[] = []
  assert.equal(
    await resolvePipelineRunMessageId(response, {
      signal: new AbortController().signal,
      onMessageId: (id) => ids.push(id),
    }),
    'first',
  )
  assert.deepEqual(ids, ['first'])
  assert.equal(
    await resolvePipelineRunMessageId(Response.json({ code: 0, data: true })),
    undefined,
  )
  assert.equal(
    await resolvePipelineRunMessageId(
      Response.json({ data: { message_id: ' ' } }),
    ),
    undefined,
  )
})

test('truncation, malformed events, missing bodies, business cancellation and read errors do not succeed', async () => {
  const options = {
    signal: new AbortController().signal,
    onMessageId: () => {},
  }
  await assert.rejects(
    resolvePipelineRunMessageId(
      sseResponse(['data: {"message_id":"first"}\n\n']),
      options,
    ),
    { code: 'INCOMPLETE_STREAM' },
  )
  await assert.rejects(
    resolvePipelineRunMessageId(
      sseResponse(['data: {invalid}\n\ndata: [DONE]\n\n']),
      options,
    ),
    SyntaxError,
  )
  await assert.rejects(resolvePipelineRunMessageId(new Response(null), options))
  await assert.rejects(
    resolvePipelineRunMessageId(
      sseResponse([
        'data: {"event":"error","message":"Task has been canceled"}\n\n',
      ]),
      options,
    ),
    { name: 'AbortError' },
  )
  const broken = new Response(
    new ReadableStream({
      start(stream) {
        stream.error(new Error('connection lost'))
      },
    }),
  )
  await assert.rejects(
    resolvePipelineRunMessageId(broken, options),
    /connection lost/,
  )
})

test(
  'abort after first ID and a terminal error both cancel a pending reader',
  { timeout: 3000 },
  async () => {
    for (const stop of [true, false]) {
      const cancelled = Promise.withResolvers<void>()
      const controller = new AbortController()
      const response = new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(
              encoder.encode(
                'data: {"message_id":"id"}\n\n' +
                  (stop ? '' : 'data: {"code":109}\n\n'),
              ),
            )
          },
          cancel() {
            cancelled.resolve()
          },
        }),
      )
      await assert.rejects(
        resolvePipelineRunMessageId(response, {
          signal: controller.signal,
          onMessageId: () => {
            if (stop) controller.abort()
          },
        }),
        stop ? { name: 'AbortError' } : { code: '109' },
      )
      await cancelled.promise
    }
  },
)

test('only confirmed END output is viewable; a failed step beats a JSON error snapshot', () => {
  const end = (progress: number, message = '{"chunks":[1]}') =>
    baseTrace({
      component_id: 'END',
      trace: [{ message: 'stale' }, baseTrace({ progress, message })],
    })
  assert.equal(isPipelineCompleted([end(0.7)]), false)
  assert.deepEqual(findPipelineEndOutput([end(1)]), { chunks: [1] })
  assert.equal(findPipelineEndOutput([end(-1)]), undefined)
  assert.equal(
    findPipelineEndOutput([
      baseTrace({ component_id: 'Parser', status: 'error' }),
      end(1),
    ]),
    undefined,
  )
  assert.equal(
    pipelineTraceStatus([end(-1, 'interrupted[CANCEL]')]),
    PipelineRuntimeStatus.STOPPED,
  )
  assert.equal(
    pipelineTraceStatus([end(-1, '[CANCEL] Dataflow cancelled.')]),
    PipelineRuntimeStatus.STOPPED,
  )
  assert.equal(pipelineTraceStatus([end(-1)]), PipelineRuntimeStatus.ERROR)
  assert.equal(pipelineTraceStatus([end(1, '')]), PipelineRuntimeStatus.SUCCESS)
  assert.equal(isPipelineEndOutputEmpty([end(1, '')]), true)
})
