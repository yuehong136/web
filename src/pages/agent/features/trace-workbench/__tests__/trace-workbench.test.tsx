import zhFlow from '@/locales/zh-CN/flow'
import { WebhookTimeline } from '../../../webhook-sheet/webhook-timeline'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createInstance } from 'i18next'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import zhAgent from '@/locales/zh-CN/agent'
import {
  adaptAgentTraceItems,
  buildTraceRunViewModel,
} from '@/pages/agent/adapters/trace'
import { TraceEmptyState } from '../components/trace-empty-state'
import { TraceSpanTree } from '../components/trace-span-tree'
import {
  createTraceWorkbenchDebugBundle,
  resolveDefaultTraceSpanId,
} from '../hooks/use-trace-workbench'
import { formatTraceDuration, formatTracePayload } from '../utils'

const i18n = createInstance()
await i18n.init({
  lng: 'zh-CN',
  resources: { 'zh-CN': { translation: { ...zhAgent, ...zhFlow } } },
  interpolation: { escapeValue: false },
})
const t = i18n.t.bind(i18n)

function renderWithI18n(element: ReactElement) {
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>{element}</I18nextProvider>,
  )
}

test('trace workbench defaults to the first error span', () => {
  const viewModel = buildTraceRunViewModel({
    canvasId: 'canvas-1',
    messageId: 'message-1',
    traceItems: adaptAgentTraceItems([
      {
        component_id: 'slow_node',
        component_name: 'Agent',
        status: 'success',
        elapsed_time: 9,
      },
      {
        component_id: 'failed_node',
        component_name: 'Tool',
        status: 'failed',
        message: 'tool failed',
        elapsed_time: 1,
      },
    ]),
  })

  assert.equal(resolveDefaultTraceSpanId(viewModel), viewModel.spans[1]?.id)
})

test('trace workbench defaults to the slowest span when there is no error', () => {
  const viewModel = buildTraceRunViewModel({
    canvasId: 'canvas-1',
    messageId: 'message-1',
    traceItems: adaptAgentTraceItems([
      {
        component_id: 'fast_node',
        component_name: 'Begin',
        status: 'success',
        elapsed_time: 0.5,
      },
      {
        component_id: 'slow_node',
        component_name: 'Agent',
        status: 'success',
        elapsed_time: 6,
      },
    ]),
  })

  assert.equal(resolveDefaultTraceSpanId(viewModel), viewModel.spans[1]?.id)
})

test('trace empty state renders unavailable reason specific content', () => {
  const noMessageMarkup = renderWithI18n(
    <TraceEmptyState reason="no-message-id" />,
  )
  const queryErrorMarkup = renderWithI18n(
    <TraceEmptyState reason="query-error" />,
  )

  assert.match(noMessageMarkup, /缺少消息 ID/)
  assert.match(queryErrorMarkup, /无法加载执行记录/)
})

test('trace debug bundle masks sensitive fields', () => {
  const viewModel = buildTraceRunViewModel({
    canvasId: 'canvas-1',
    messageId: 'message-1',
    traceItems: adaptAgentTraceItems([
      {
        component_id: 'agent_0',
        component_name: 'Agent',
        status: 'success',
        inputs: {
          token: 'token-value',
          nested: { api_key: 'api-key-value' },
        },
        trace: [
          {
            tool_name: 'http_request',
            arguments: { authorization: 'Bearer secret-token' },
            result: { password: 'secret-password' },
          },
        ],
      },
    ]),
  })
  const bundle = createTraceWorkbenchDebugBundle(
    viewModel,
    viewModel.spans[0]?.id,
  )
  const serialized = JSON.stringify(bundle)

  assert.match(serialized, /\[MASKED\]/)
  assert.doesNotMatch(serialized, /token-value/)
  assert.doesNotMatch(serialized, /api-key-value/)
  assert.doesNotMatch(serialized, /secret-token/)
  assert.doesNotMatch(serialized, /secret-password/)
})

test('trace span tree renders tool child spans', () => {
  const viewModel = buildTraceRunViewModel({
    canvasId: 'canvas-1',
    messageId: 'message-1',
    traceItems: adaptAgentTraceItems([
      {
        component_id: 'agent_0',
        component_name: 'Agent',
        status: 'success',
        trace: [
          {
            tool_name: 'tavily_search',
            arguments: { query: 'ragflow' },
            result: { ok: true },
          },
        ],
      },
    ]),
  })
  const markup = renderWithI18n(
    <TraceSpanTree
      spans={viewModel.spans}
      selectedSpanId={viewModel.spans[0]?.children[0]?.id}
      onSelect={() => {}}
    />,
  )

  assert.match(markup, /Agent/)
  assert.match(markup, /tavily_search/)
})

test('trace workbench source does not parse raw trace field names', () => {
  const files = [
    'src/pages/agent/features/trace-workbench/index.tsx',
    'src/pages/agent/features/trace-workbench/hooks/use-trace-workbench.ts',
    'src/pages/agent/features/trace-workbench/components/trace-header.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-summary-strip.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-span-tree.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-span-row.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-span-detail.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-insight-panel.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-io-panel.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-json-viewer.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-raw-panel.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-error-panel.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-debug-actions.tsx',
    'src/pages/agent/features/trace-workbench/components/trace-empty-state.tsx',
  ]
  const source = files.map((file) => readFileSync(file, 'utf8')).join('\n')

  assert.doesNotMatch(source, /tool_name|elapsed_time|component_id/)
})

test('trace workbench formats durations in seconds without rounding to zero', () => {
  assert.equal(formatTraceDuration(0, t), '未记录')
  assert.equal(formatTraceDuration(0.0004, t), '0.001s')
  assert.equal(formatTraceDuration(0.0012, t), '0.001s')
  assert.equal(formatTraceDuration(0.008, t), '0.008s')
  assert.equal(formatTraceDuration(1.606, t), '1.606s')
})

test('trace workbench dedupes identical input and output array entries for display', () => {
  const payload = formatTracePayload(
    [{ query: 'openclaw' }, { query: 'openclaw' }, { query: 'ragflow' }],
    'empty',
    { dedupeArrays: true },
  )

  assert.equal(
    payload.text,
    JSON.stringify([{ query: 'openclaw' }, { query: 'ragflow' }], null, 2),
  )
})

test('webhooks identify Querit from the event, preserve failures, and ignore tool names in output', () => {
  const html = renderWithI18n(
    <WebhookTimeline
      events={[
        {
          event: 'tool_call',
          data: {
            tool: 'querit_search_1',
            arguments: { api_key: 'never-show' },
          },
        },
        {
          event: 'tool_result',
          data: { tool_type: 'QueritSearch', error: 'lookup failed' },
        },
        {
          event: 'node_finished',
          data: {
            component_name: 'Agent',
            output: { tool: 'querit_search_0' },
          },
        },
        {
          event: 'tool_call',
          data: { tool_type: 'MCP', tool: 'querit', component_name: 'Custom' },
        },
      ]}
    />,
  )
  assert.match(html, /tool_call · Querit 搜索/)
  assert.match(html, /tool_result · Querit 搜索/)
  assert.match(html, /lookup failed/)
  assert.doesNotMatch(html, /never-show/)
  assert.match(html, /node_finished · Agent/)
  assert.match(html, /tool_call · Custom/)
})
