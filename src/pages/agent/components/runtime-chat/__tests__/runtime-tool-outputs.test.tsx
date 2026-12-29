import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { APIError } from '@/api/client-types'
import { SharedToolTrace } from '../../../share/shared-tool-trace'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import type { INodeEvent } from '../../../hooks/use-node-loading'
import { createRuntimeTranscript } from '../../../features/runtime-workbench/runtime-transcript'
import {
  AgentRuntimeStatus,
  type RuntimeMessage,
} from '../../../features/runtime-workbench/types'
import { RuntimeChatMessageList } from '../runtime-chat-message-list'

vi.mock('@/components/chat/MarkdownCodeBlock', () => ({
  mergeMarkdownComponents: () => ({}),
  useMarkdownComponents: () => ({}),
  markdownConfig: {},
}))
vi.mock('@/components/chat/streaming-x-markdown', () => ({
  StreamingXMarkdown: ({ content }: { content: string }) => <p>{content}</p>,
}))
// The image itself is read with the user's token; here it is enough to see
// which runtime file a row asks for.
vi.mock('@/components/knowledge/document-image', () => ({
  DocumentImagePreviewProvider: ({
    children,
  }: {
    children: React.ReactNode
  }) => <>{children}</>,
  DocumentImage: ({
    source,
    alt,
  }: {
    source: { kind: string; fileId: string }
    alt: string
  }) => <img data-runtime-file={source.fileId} alt={alt} />,
}))

const FILE_ID = 'f'.repeat(32)
const URL = `/api/v1/documents/runtime/${FILE_ID}/image`
const STARTED_AT = 1_800_000_000_000

const step: INodeEvent = {
  event: 'node_started',
  data: {
    component_id: 'Agent:one',
    component_name: 'Agent',
    component_type: 'Agent',
  },
}
const call = (expected_output: unknown): INodeEvent => ({
  event: 'tool_call',
  data: {
    call_id: 'c1',
    component_id: 'Agent:one',
    tool: 'image_generation_0',
    tool_type: 'ImageGeneration',
    status: 'running',
    expected_output,
    received_at: STARTED_AT,
  },
})
const result = (data: Record<string, unknown>): INodeEvent => ({
  event: 'tool_result',
  data: {
    call_id: 'c1',
    component_id: 'Agent:one',
    tool: 'image_generation_0',
    tool_type: 'ImageGeneration',
    duration_ms: 32100,
    ...data,
  },
})
const images = [
  { id: FILE_ID, name: 'image-1.png', url: URL, mime_type: 'image/png' },
]

let root: Root
let host: HTMLDivElement

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.useFakeTimers({ now: STARTED_AT })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function draw(message: Partial<RuntimeMessage>) {
  const transcript = createRuntimeTranscript([
    { id: 'q', role: 'user', content: 'Draw a kite' },
    { id: 'a', role: 'assistant', content: '', ...message },
  ])
  await act(async () =>
    root.render(
      <RuntimeChatMessageList
        canvasId="canvas"
        rows={transcript.rows}
        status={
          message.isStreaming
            ? AgentRuntimeStatus.RUNNING
            : AgentRuntimeStatus.SUCCESS
        }
        onSubmitAwaitingInputs={() => {}}
      />,
    ),
  )
  return transcript
}

const answer = () => host.querySelector('[data-message-id="assistant_a"]')!
const placeholders = () =>
  [...answer().querySelectorAll<HTMLElement>('[data-image-placeholder]')].map(
    (tile) => [tile.style.aspectRatio, tile.style.maxWidth],
  )

it('holds the place of each image and counts the wait while the tool runs', async () => {
  const transcript = await draw({
    isStreaming: true,
    logEvents: [step, call({ type: 'image', count: 2, size: '1536x1024' })],
  })

  expect(placeholders()).toEqual([
    ['1536 / 1024', '1536px'],
    ['1536 / 1024', '1536px'],
  ])
  const active = () =>
    answer().querySelector('[data-active-tool-call]')?.textContent
  expect(active()).toBe('Generating image0s')
  expect(answer().textContent).not.toContain('minute or two')

  await act(async () => vi.advanceTimersByTime(12_000))
  expect(active()).toBe('Generating image12s')
  expect(answer().textContent).not.toContain('minute or two')

  // A wait that has outlasted the usual one is told what to expect.
  await act(async () => vi.advanceTimersByTime(9_000))
  expect(active()).toBe('Generating image21s')
  expect(answer().textContent).toContain(
    'A complex image can take a minute or two.',
  )

  // The image is shown when its call ends, before the answer is written.
  await act(async () =>
    transcript.updateMessage('a', (row) => ({
      ...row,
      logEvents: [
        ...(row.logEvents ?? []),
        result({ status: 'completed', files: images }),
      ],
    })),
  )
  expect(placeholders()).toEqual([])
  expect(answer().querySelector('[data-active-tool-call]')).toBeNull()
  expect(
    answer().querySelector('[data-tool-output="images"] img'),
  ).toMatchObject({ alt: 'image-1.png' })
  expect(
    answer()
      .querySelector('[data-tool-output="images"] img')
      ?.getAttribute('data-runtime-file'),
  ).toBe(FILE_ID)
  expect(
    answer().querySelector('[data-tool-call-status="completed"]')?.textContent,
  ).toBe('Image generated32.1s')

  // Once the answer's own text links the image, the answer is where it is shown.
  await act(async () =>
    transcript.updateMessage('a', (row) => ({
      ...row,
      content: `Here is your kite.\n\n![image-1.png](${URL})`,
      isStreaming: false,
    })),
  )
  expect(answer().querySelector('[data-tool-output]')).toBeNull()
  expect(answer().textContent).toContain('Here is your kite.')
})

it('holds a square place when the size is left to the image model', async () => {
  await draw({
    isStreaming: true,
    logEvents: [step, call({ type: 'image', count: 1 })],
  })
  expect(placeholders()).toEqual([['1024 / 1024', '1024px']])
})

it('says in plain words that the provider refused, and keeps its wording out', async () => {
  await draw({
    isStreaming: true,
    logEvents: [
      step,
      call({ type: 'image', count: 1 }),
      result({
        status: 'failed',
        error: 'Your request was rejected by the safety system.',
        error_code: 'moderation_blocked',
      }),
    ],
  })
  expect(placeholders()).toEqual([])
  expect(
    answer().querySelector('[data-tool-output="failed"]')?.textContent,
  ).toBe(
    "The image was blocked by the provider's content moderation. Change the description and try again.",
  )
  expect(
    answer().querySelector('[data-tool-call-status="failed"]')?.textContent,
  ).toBe('Image blocked by content moderation32.1s')
  // The step itself has not failed: the Agent goes on to tell the user.
  expect(answer().textContent).not.toContain('1 failed')
})

it('leaves no place held once the run has ended without a result', async () => {
  await draw({
    isStreaming: false,
    logEvents: [step, call({ type: 'image', count: 1 })],
  })
  expect(answer().querySelector('[data-tool-output]')).toBeNull()
  expect(
    answer().querySelector('[data-tool-call-status="abort"]')?.textContent,
  ).toBe('Image generation not confirmed')
})

it('names any other tool it is waiting on', async () => {
  await draw({
    isStreaming: true,
    logEvents: [
      step,
      {
        event: 'tool_call',
        data: {
          call_id: 's1',
          component_id: 'Agent:one',
          tool: 'tavily_search_1',
          tool_type: 'TavilySearch',
          status: 'running',
          received_at: STARTED_AT,
        },
      },
    ],
  })
  await act(async () => vi.advanceTimersByTime(3_000))
  expect(answer().querySelector('[data-active-tool-call]')?.textContent).toBe(
    'Calling tavily_search3s',
  )
  expect(answer().querySelector('[data-tool-output]')).toBeNull()
})

it('names the running Querit search and keeps the status of its own call', async () => {
  const query = { tool: 'querit_search_0', tool_type: 'QueritSearch' }
  const first = call(undefined)
  const transcript = await draw({
    isStreaming: true,
    logEvents: [step, { ...first, data: { ...first.data, ...query } }],
  })
  expect(answer().textContent).toContain('Searching with Querit')
  await act(async () =>
    transcript.updateMessage('a', (row) => ({
      ...row,
      logEvents: [
        ...(row.logEvents ?? []),
        result({ ...query, status: 'completed' }),
      ],
    })),
  )
  expect(answer().textContent).toContain('Called Querit search')
  expect(answer().textContent).not.toContain('querit_search_0')
})

it('labels public Querit traces without exposing arguments or changing unrelated tools', async () => {
  vi.useRealTimers()
  const client = new QueryClient()
  const trace = vi.spyOn(apiClient, 'get').mockResolvedValue({
    retcode: 0,
    data: [
      {
        component_id: 'Agent:one',
        trace: [
          { tool_name: 'querit_search_2', path: 'Agent', elapsed_time: 0.1 },
          { tool_name: 'custom_function_2', path: 'Agent', elapsed_time: null },
        ],
      },
    ],
  })
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <SharedToolTrace agent="a" message="m" token="visit" />
        </QueryClientProvider>,
      ),
    )
    expect(trace).not.toHaveBeenCalled()
    await act(async () => {
      host.querySelector('summary')?.click()
      await vi.waitFor(() => expect(trace).toHaveBeenCalledTimes(1))
    })
    expect(trace).toHaveBeenCalledTimes(1)
    expect(
      Array.from(host.querySelectorAll('li'), (li) => li.textContent),
    ).toEqual(['Querit search', 'custom_function_2'])
    expect(host.textContent).not.toContain('never-show')
  } finally {
    trace.mockRestore()
    client.clear()
  }
})

it.each(['denied', 'expired', 'private'] as const)(
  'shared tools distinguish %s without a fallback request',
  async (kind) => {
    vi.useRealTimers()
    const client = new QueryClient()
    const read = vi.spyOn(apiClient, 'get')
    if (kind === 'denied')
      read.mockRejectedValue(new APIError(200, '102', 'private diagnostic'))
    else
      read.mockResolvedValue({
        retcode: 0,
        data:
          kind === 'expired'
            ? {}
            : [
                {
                  component_id: 'agent',
                  trace: [
                    {
                      path: 'Agent',
                      tool_name: 'lookup',
                      elapsed_time: 0.1,
                      arguments: { secret: 'never-show' },
                    },
                  ],
                },
              ],
      })
    try {
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <SharedToolTrace agent="a" message="m" token="private-token" />
          </QueryClientProvider>,
        ),
      )
      await act(async () => {
        host.querySelector('summary')?.click()
        await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1))
      })
      expect(host.textContent).toContain(
        kind === 'denied'
          ? 'You cannot view tool steps'
          : kind === 'expired'
            ? 'No tool steps available'
            : 'Could not load tool steps',
      )
      expect(host.textContent).not.toMatch(/private|never-show|lookup/)
      expect(read).toHaveBeenCalledTimes(1)
      expect(read.mock.calls[0]?.[0]).toBe('/agentbots/a/logs/m')
      expect(
        JSON.stringify(
          client
            .getQueryCache()
            .getAll()
            .map((q) => q.queryKey),
        ),
      ).not.toContain('private-token')
    } finally {
      read.mockRestore()
      client.clear()
    }
  },
)
