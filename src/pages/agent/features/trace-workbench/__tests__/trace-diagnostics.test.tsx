import { act, StrictMode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { agentAPI } from '@/api/agent'
import { RuntimeThoughtChain } from '../../runtime-workbench/components/runtime-thought-chain'
import { RuntimeLogPanel } from '../../runtime-workbench/components/runtime-log-panel'
import {
  AgentRuntimeStatus,
  type AgentRuntimeController,
} from '../../runtime-workbench/types'
import { buildRuntimeThoughtChainNodes } from '../../runtime-workbench/thought-chain-utils'
import { createRuntimeRows } from '../../runtime-workbench/runtime-transcript'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import {
  adaptAgentTraceItems,
  buildTraceDebugBundle,
  buildTraceRunViewModel,
  buildTraceSpansFromRuntimeEvents,
} from '@/pages/agent/adapters/trace'
import { maskSensitivePayload } from '@/pages/agent/adapters/trace-utils'
import {
  parseTraceDiagnostic,
  traceAdvice,
} from '@/pages/agent/adapters/trace-diagnostics'
import { setProductLanguage } from '@/locales/i18n'
import { TraceFailures } from '../components/trace-failures'
import {
  matchesTraceNode,
  TraceNodeLocator,
  TraceCanvasContext,
} from '../components/trace-node-locator'
import { useTraceWorkbench } from '../hooks/use-trace-workbench'

const stack = [
  'TimeoutError: do not show this payload',
  '    at run (/Users/private/project/start.ts:20:7)',
  '    at run (/Users/private/project/start.ts:20:7)',
  '    at next (node:internal/process/task_queues:40:15)',
  '    at call (/Users/private/node_modules/tool/http.js:15:3)',
  '    at token (https://untrusted.invalid/tool.ts:122:11)',
  '    at call (https://untrusted.invalid/query?signature=secret.ts:11:1)',
].join('\n')

const makeRun = (items: unknown[]) =>
  buildTraceRunViewModel({
    canvasId: 'editor',
    messageId: 'turn',
    traceItems: adaptAgentTraceItems(items),
  })

it('keeps only safe, recorded positions and preserves repeated calls', () => {
  const diagnostic = parseTraceDiagnostic(stack)
  expect(diagnostic.type).toBe('TimeoutError')
  expect(diagnostic.reason).toBe('timeout')
  expect(diagnostic.frames.map((frame) => frame.file)).toEqual([
    'start.ts',
    'start.ts',
    'task_queues',
    'http.js',
  ])
  expect(diagnostic.frames.map((frame) => frame.internal)).toEqual([
    false,
    false,
    true,
    true,
  ])
  expect(JSON.stringify(diagnostic)).not.toMatch(
    /private|payload|untrusted|signature/,
  )
  expect(parseTraceDiagnostic('No stack available').frames).toEqual([])
  expect(
    parseTraceDiagnostic('The tool returned TimeoutError').type,
  ).toBeUndefined()
  expect(
    parseTraceDiagnostic('not supported', '__proto__').type,
  ).toBeUndefined()
  expect(parseTraceDiagnostic('x'.repeat(40000)).truncated).toBe(true)
})

it('reads Python traceback coordinates without importing source or locals', () => {
  const diagnostic = parseTraceDiagnostic(
    [
      'Traceback (most recent call last):',
      '  File "/home/private/worker.py", line 80, in fetch',
      '    raise PermissionError(secret)',
      '  File "/env/site-packages/vendor/client.py", line 25, in send',
      'PermissionError: do not show',
    ].join('\n'),
  )
  expect(diagnostic.reason).toBe('permission')
  expect(diagnostic.frames).toMatchObject([
    { file: 'worker.py', name: 'fetch', lineNumber: '80', internal: false },
    { file: 'client.py', name: 'send', lineNumber: '25', internal: true },
  ])
  expect(JSON.stringify(diagnostic)).not.toMatch(/private|secret|do not show/)
})

it('only diagnoses recorded failures and never attributes a child error to a successful parent', () => {
  const run = makeRun([
    {
      component_id: 'owner',
      component_name: 'Owner',
      status: 'success',
      trace: [
        { tool_name: 'lookup', status: 'error', error: stack },
        {
          tool_name: 'unknown',
          arguments: { query: 'TimeoutError: not a recorded fault' },
        },
      ],
    },
    { component_name: 'Agent', status: 'failed' },
  ])
  const parent = run.spans[0]!
  expect(parent.status).toBe('success')
  expect(parent.children[0]).toMatchObject({
    status: 'error',
    componentId: 'owner',
    diagnostic: { reason: 'timeout' },
  })
  expect(parent.children[1]!.status).toBe('unknown')
  expect(run.spans[1]!.componentId).toBeUndefined()
  expect(traceAdvice(run.spans[1]!)).toBe('general')
  expect(run.summary.errorCount).toBe(2)
  expect(run.issues).toHaveLength(2)
})

it('separates loop iterations and keeps local failures even with a partial server trace', () => {
  const good = {
    event: 'node_finished',
    message: 'Done',
    data: { component_id: 'same', outputs: { _ERROR: '' } },
  }
  const failed = {
    event: 'node_finished',
    data: { component_id: 'same', outputs: { _ERROR: stack } },
  }
  const events = [
    good,
    { event: 'node_started', data: { component_id: 'same' } },
    failed,
  ]
  const steps = buildTraceSpansFromRuntimeEvents(events)
  expect(steps.map((step) => step.status)).toEqual(['success', 'error'])
  expect(steps[0]!.id).not.toEqual(steps[1]!.id)
  const run = buildTraceRunViewModel({
    messageId: 'test',
    traceItems: adaptAgentTraceItems([
      { component_id: 'same', status: 'success' },
    ]),
    runtimeEvents: events,
  })
  expect(run.spans.map((span) => span.status)).toEqual(['success', 'error'])
  expect(run.issues[0]!.spanId).toEqual(run.spans[1]!.id)
  expect(run.spans[1]!.diagnostic?.reason).toEqual('timeout')
  for (const status of ['failed', 'running']) {
    const partial = buildTraceRunViewModel({
      messageId: 'partial',
      traceItems: adaptAgentTraceItems([{ component_id: 'same', status }]),
      runtimeEvents: [failed],
    })
    expect(partial.spans).toHaveLength(1)
    expect(partial.spans[0]).toMatchObject({
      status: 'error',
      diagnostic: { reason: 'timeout' },
    })
  }
  const collisions = makeRun(
    ['a:1', 'a-1', 'a:1'].map((component_id) => ({
      component_id,
      status: 'failed',
    })),
  )
  expect(new Set(collisions.spans.map((span) => span.id)).size).toBe(3)
})

it('keeps the shared bundle free of raw errors, prompts, tool data and source paths', () => {
  const run = makeRun([
    {
      component_id: 'one',
      status: 'error',
      error: stack,
      inputs: { text: 'prompt-sentinel' },
      outputs: { answer: 'result-sentinel' },
      trace: [
        {
          tool_name: 'call',
          arguments: 'argument-sentinel',
          result: 'result-sentinel',
        },
        {
          path: 'https://untrusted.invalid/?signature=private',
          status: 'error',
        },
      ],
    },
  ])
  const bundle = JSON.stringify(
    buildTraceDebugBundle(run, { selectedSpanId: run.spans[0]!.id }),
  )
  expect(bundle).toContain('start.ts')
  expect(run.spans[0]!.children[1]!.name).toBe('tool-2')
  expect(bundle).not.toMatch(/sentinel|private|payload|untrusted|secret/)
  const details = maskSensitivePayload({
    token: 'private-token',
    result: JSON.stringify({
      api_key: 'private-key',
      nested: { cookie: 'private-cookie' },
    }),
    error:
      'Authorization: Bearer private-authorization\nclient_secret="private-secret"',
    headers: 'https://user:private-auth@example.invalid/',
  })
  expect(JSON.stringify(details)).not.toContain('private')
})

it('withholds partial multiline keys and private values from both trace views and copies', () => {
  const payload = {
    message: 'Tool failed\n-----BEGIN OPENSSH PRIVATE KEY-----\nopaque-body',
    details: JSON.stringify([{ name: 'X-Api-Key', value: 'opaque-header' }]),
    settings: [
      { key: 'passphrase', default_value: 'opaque-default' },
      { key: 'timeout', value: 30 },
    ],
  }
  const result = maskSensitivePayload(payload)
  expect(JSON.stringify(result)).not.toContain('opaque-')
  expect(result).toMatchObject({
    message: '[MASKED]',
    settings: [
      { key: 'passphrase', default_value: '[MASKED]' },
      { key: 'timeout', value: 30 },
    ],
  })
})

it('retains manual step selection across refresh and restricts navigation to the current editor', async () => {
  await setProductLanguage('en-US')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const locate = vi.fn(() => true)
  const canvas = {
    canvasId: 'editor',
    canLocate: ({ id }: { id: string }) => id === 'one',
    locate,
  }
  const good = {
    component_id: 'one',
    status: 'success',
    component_name: 'Good',
  }
  const failed = {
    component_id: 'one',
    status: 'failed',
    component_name: 'First',
    error: stack,
  }
  const missing = {
    component_id: 'two',
    status: 'failed',
    component_name: 'Second',
  }
  function Fixture({ items }: { items: unknown[] }) {
    const run = makeRun(items)
    const state = useTraceWorkbench(run)
    return (
      <TraceCanvasContext value={canvas}>
        <TraceFailures
          viewModel={run}
          selectedSpanId={state.selectedSpanId}
          onSelect={state.selectSpan}
        />
        <TraceNodeLocator canvasId="another" target={{ id: 'one' }} />
      </TraceCanvasContext>
    )
  }
  const render = async (items: unknown[]) =>
    act(async () => root.render(<Fixture items={items} />))
  const find = (label: string) =>
    Array.from(host.querySelectorAll('button')).find(
      (btn) =>
        btn.textContent?.includes(label) ||
        btn.getAttribute('aria-label') === label,
    )
  try {
    await render([good])
    expect(host.textContent).toBe('')
    await render([failed, missing])
    expect(host.textContent).toContain('First failed')
    expect(host.textContent).not.toMatch(/private|payload|untrusted/)
    await act(async () => find('Show node on canvas')!.click())
    expect(locate).toHaveBeenCalledWith({
      id: 'one',
      name: 'First',
      type: undefined,
    })
    await act(async () => find('Next failed step')!.click())
    await render([failed, missing])
    expect(host.textContent).toContain('Second failed')
    expect(host.textContent).toContain('missing from the current canvas')
    expect(find('Show node on canvas')).toBeUndefined()
    expect(host.querySelector('[data-trace-frames]')).toBeNull()
    await act(async () => find('Previous failed step')!.click())
    expect(host.textContent).toContain('First failed')
    await render([])
    expect(host.textContent).toBe('')
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})

it('finds the node of a log row, only on the canvas that ran it', async () => {
  await setProductLanguage('en-US')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const locate = vi.fn(() => true)
  const render = (canvasId: string) =>
    act(async () =>
      root.render(
        <TraceCanvasContext
          value={{ canvasId: 'editor', canLocate: () => true, locate }}
        >
          <RuntimeThoughtChain
            canvasId={canvasId}
            nodes={buildRuntimeThoughtChainNodes([
              {
                event: 'node_finished',
                data: {
                  component_id: 'Agent:One',
                  component_type: 'Agent',
                  component_name: 'Check terms',
                },
              },
            ])}
          />
        </TraceCanvasContext>,
      ),
    )
  try {
    await render('editor')
    const find = () =>
      Array.from(host.querySelectorAll('button')).find(
        (button) => button.getAttribute('aria-label') === 'Show node on canvas',
      )
    await act(async () => find()!.click())
    expect(locate).toHaveBeenCalledWith({
      id: 'Agent:One',
      type: 'Agent',
      name: 'Check terms',
    })
    await render('another')
    expect(find()).toBeUndefined()
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})

it('does not focus a hidden, renamed or replaced node that reused an ID', () => {
  const current = { id: 'A', data: { label: 'Agent', name: 'Check terms' } }
  const target = { id: 'A', type: 'Agent', name: 'Check terms' }
  expect(matchesTraceNode(current, target)).toBe(true)
  expect(matchesTraceNode(current, { ...target, name: 'Previous task' })).toBe(
    false,
  )
  expect(matchesTraceNode(current, { ...target, type: 'Tool' })).toBe(false)
  expect(matchesTraceNode({ ...current, hidden: true }, target)).toBe(false)
  expect(matchesTraceNode({ ...current, focusable: false }, target)).toBe(false)
})

it('keeps the manually folded live timeline across terminal status and cancels obsolete requests', async () => {
  await setProductLanguage('en-US')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const fetchTrace = vi
    .spyOn(agentAPI, 'fetchTrace')
    .mockImplementation(() => new Promise(() => {}))
  const rows = createRuntimeRows()
  const render = async (id: string, terminal: boolean) => {
    const data = {
      component_id: 'one',
      component_name: 'Review',
      inputs: { query: 'review' },
    }
    const controller = {
      canvasId: 'canvas',
      currentMessageId: id,
      rows,
      beginInputs: [],
      status: terminal ? AgentRuntimeStatus.ERROR : AgentRuntimeStatus.RUNNING,
      loading: !terminal,
      summary: { lastRunAt: Date.now() },
      logEvents: [
        { event: 'node_started', message_id: id, data },
        ...(terminal
          ? [
              {
                event: 'node_finished',
                message_id: id,
                data: { ...data, error: stack },
              },
              {
                event: 'workflow_finished',
                message_id: id,
                data: {
                  outputs: { _ERROR: stack },
                  usage: {
                    calls: 2,
                    prompt_tokens: 37,
                    completion_tokens: 11,
                    total_tokens: 48,
                  },
                },
              },
            ]
          : []),
      ],
    } as unknown as AgentRuntimeController
    await act(async () =>
      root.render(
        <StrictMode>
          <MemoryRouter>
            <QueryClientProvider client={client}>
              <RuntimeLogPanel controller={controller} />
            </QueryClientProvider>
          </MemoryRouter>
        </StrictMode>,
      ),
    )
  }
  const toggle = () =>
    host.querySelector<HTMLButtonElement>(
      '.runtime-timeline [data-slot=trace-collapsible-trigger]',
    )!
  try {
    await render('turn-1', false)
    expect(fetchTrace).not.toHaveBeenCalled()
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    const original = toggle()
    await act(async () => toggle().click())
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    await render('turn-1', true)
    await render('turn-1', true)
    expect(host.textContent).toContain(
      'Model calls2Total tokens48Input tokens37Output tokens11',
    )
    expect(fetchTrace).toHaveBeenCalledTimes(1)
    expect(toggle()).toBe(original)
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(host.querySelector('[data-trace-failures]')?.textContent).toContain(
      'TimeoutError',
    )
    expect(host.querySelector('[aria-label="Next failed step"]')).toBeNull()
    expect(
      host.querySelectorAll(
        '.runtime-timeline [data-slot=trace-collapsible-trigger]',
      ),
    ).toHaveLength(2)
    const first = fetchTrace.mock.calls[0]![2]
    expect(first?.aborted).toBe(false)
    await render('turn-2', false)
    expect(host.textContent).not.toContain('Total tokens')
    expect(first?.aborted).toBe(true)
    expect(host.querySelector('[data-trace-failures]')).toBeNull()
    await render('turn-2', true)
    expect(fetchTrace).toHaveBeenCalledTimes(2)
    const second = fetchTrace.mock.calls[1]![2]
    await act(async () => root.render(null))
    expect(second?.aborted).toBe(true)
    await render('turn-3', true)
    expect(fetchTrace).toHaveBeenCalledTimes(3)
  } finally {
    await act(async () => root.unmount())
    fetchTrace.mockRestore()
    client.clear()
    rows.dispose()
    host.remove()
  }
})
