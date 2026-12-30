import assert from 'node:assert/strict'
import test from 'node:test'
import type { AgentTraceItem } from '@/types/agent'
import { PipelineRuntimeStatus, PipelineWorkbenchView } from '../types'
import {
  buildPipelineSummary,
  buildPipelineResultPath,
  findFirstPipelineRunFile,
  findLastFailureMessage,
  findPipelineEndOutput,
  isPipelineCompleted,
  pipelineTraceStatus,
  isPipelineEndOutputEmpty,
} from '../utils'

const baseTrace = (partial: Partial<AgentTraceItem>): AgentTraceItem => ({
  component_id: '',
  component_name: '',
  status: 'unknown',
  ...partial,
})

test('isPipelineCompleted requires a confirmed END even when the message contains valid JSON', () => {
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
        trace: [{ progress: 1, message: '{"chunks":[1,2]}' }],
      }),
    ]),
    true,
  )
})

test('findPipelineEndOutput only accepts JSON from a successful END', () => {
  assert.equal(findPipelineEndOutput(undefined), undefined)

  const parsed = findPipelineEndOutput([
    baseTrace({
      component_id: 'END',
      trace: [{ progress: 1, message: '{"chunks":[1,2]}' }],
    }),
  ])
  assert.deepEqual(parsed, { chunks: [1, 2] })

  for (const row of [
    { message: '{"chunks":[1]}' },
    { progress: 0.5, message: '{"chunks":[1]}' },
    { progress: 1, message: 'Debug run completed' },
    { progress: 1, message: '{"chunks":[' },
    { progress: 1 },
  ]) {
    const trace = [baseTrace({ component_id: 'END', trace: [row] })]
    assert.equal(isPipelineCompleted(trace), row.progress === 1)
    assert.equal(findPipelineEndOutput(trace), undefined)
  }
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
        trace: [{ progress: 1, message: '{"a":1}' }],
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
    ['[]', true],
    ['{}', true],
    ['"  "', true],
    ['"正文"', false],
    ['[{"metadata":{},"text":"正文"}]', false],
  ] as const) {
    const trace = [
      baseTrace({ component_id: 'END', trace: [{ progress: 1, message }] }),
    ]
    assert.equal(isPipelineEndOutputEmpty(trace), empty, message)
    assert.deepEqual(
      findPipelineEndOutput(trace),
      empty ? undefined : JSON.parse(message),
    )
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
