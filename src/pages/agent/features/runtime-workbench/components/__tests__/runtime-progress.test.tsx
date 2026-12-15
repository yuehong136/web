import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import type { INodeEvent } from '../../../../hooks/use-node-loading'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
  type AgentRuntimeController,
} from '../../types'
import { RuntimeProgress } from '../runtime-progress'

const STARTED_AT = 1_800_000_000_000

const started = (
  component_id: string,
  component_name: string,
  component_type: string,
): INodeEvent => ({
  event: 'node_started',
  data: { component_id, component_name, component_type },
})

// An Agent whose answer the next step writes out: both are at work while the
// Agent waits on its tool, and the later one says nothing of the wait.
const events: INodeEvent[] = [
  started('Agent:one', 'Painter', 'Agent'),
  started('Message:one', 'Reply', 'Message'),
  {
    event: 'tool_call',
    data: {
      call_id: 'c1',
      component_id: 'Agent:one',
      tool: 'image_generation_0',
      tool_type: 'ImageGeneration',
      status: 'running',
      received_at: STARTED_AT,
    },
  },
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

const draw = (logEvents: INodeEvent[]) =>
  act(async () =>
    root.render(
      <RuntimeProgress
        controller={
          {
            status: AgentRuntimeStatus.RUNNING,
            loading: true,
            logEvents,
            isTaskMode: false,
            hasMessages: true,
            rows: { getMessages: () => [] },
            handleStop: () => {},
          } as unknown as AgentRuntimeController
        }
        view={RuntimeWorkbenchView.CONVERSATION}
        onNavigate={() => {}}
      />,
    ),
  )

it('names the step that waits on a tool, the tool, and the seconds waited', async () => {
  await draw(events)
  await act(async () => vi.advanceTimersByTime(7_000))
  const bar = host.querySelector('[data-run-status="running"] output')
  expect(bar?.textContent).toContain('Painter')
  expect(bar?.textContent).not.toContain('Reply')
  expect(bar?.querySelector('[data-active-tool-call]')?.textContent).toBe(
    'Generating image7s',
  )
})

it('names the latest running step once no tool is being waited on', async () => {
  await draw([
    ...events,
    {
      event: 'tool_result',
      data: {
        call_id: 'c1',
        component_id: 'Agent:one',
        tool: 'image_generation_0',
        tool_type: 'ImageGeneration',
        status: 'completed',
        duration_ms: 7000,
      },
    },
  ])
  const bar = host.querySelector('[data-run-status="running"] output')
  expect(bar?.textContent).toContain('Reply')
  expect(bar?.querySelector('[data-active-tool-call]')).toBeNull()
})
