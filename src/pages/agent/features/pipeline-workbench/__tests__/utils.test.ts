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
