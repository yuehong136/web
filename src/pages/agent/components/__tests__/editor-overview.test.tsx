import { act, type ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { resetCanvasState, useCanvasState } from '../../canvas/canvas-state'
import { useLastRun } from '../../canvas/last-run'
import { useViewPreferences } from '../../canvas/view-preferences'
import { Operator } from '../../constant'
import { PipelineWorkbenchView } from '../../features/pipeline-workbench/types'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
} from '../../features/runtime-workbench/types'
import { useEditorOverview } from '../../hooks/use-editor-overview'
import { NodeMessageEventType } from '../../hooks/use-node-loading'
import type { RunSummary } from '../../hooks/use-runtime-panel'
import useGraphStore from '../../store'
import type { RAGFlowNodeType } from '../../types'
import { EditorOverviewPanel } from '../editor-overview/panel'

const view = createReactHarness()
const onOpenRuntime = vi.fn()
const onOpenVariables = vi.fn()
const onClose = vi.fn()
const idle: RunSummary = {
  status: AgentRuntimeStatus.IDLE,
  currentView: RuntimeWorkbenchView.RUN,
  messageCount: 0,
  hasLogs: false,
}
const render = (
  props: Partial<ComponentProps<typeof EditorOverviewPanel>> = {},
) =>
  view.render(
    <EditorOverviewPanel
      id="overview"
      issues={[]}
      run={idle}
      onOpenRuntime={onOpenRuntime}
      onOpenVariables={onOpenVariables}
      onClose={onClose}
      {...props}
    />,
  )
const headings = () =>
  [...document.querySelectorAll('h3')].map(({ textContent }) => textContent)
const click = (name: string) =>
  act(async () =>
    [...document.querySelectorAll('button')]
      .find((element) =>
        (element.getAttribute('aria-label') ?? element.textContent)?.includes(
          name,
        ),
      )!
      .click(),
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  localStorage.clear()
  useViewPreferences.setState({ overviewHidden: false })
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  resetCanvasState()
  useLastRun.setState(useLastRun.getInitialState(), true)
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('has a part only for what there is to say', async () => {
  await render()
  expect(headings()).toEqual([])
  expect(document.body.textContent).toContain('Nothing needs your attention')

  await render({
    issues: [
      {
        kind: 'noModel',
        nodeId: 'Agent:Write',
        name: 'Write',
        operator: Operator.Agent,
      },
    ],
    variables: {
      order: { name: 'order_id', type: 'string', value: '' },
      prefs: { name: 'prefs', type: 'object', value: { lang: 'zh' } },
    } as never,
  })
  expect(headings()).toEqual(['Needs attention1', 'Conversation variables2'])
  expect(document.body.textContent).not.toContain('Nothing needs')
  expect(
    [...document.querySelectorAll('dl > div')].map(
      ({ textContent }) => textContent,
    ),
  ).toEqual(['order_idstringEmpty', 'prefsobject{"lang":"zh"}'])

  await click('WriteNo model selected yet')
  expect(useCanvasState.getState().inspected).toMatchObject({
    nodeId: 'Agent:Write',
  })
  await click('Edit conversation variables')
  expect(onOpenVariables).toHaveBeenCalledOnce()
})

it('tells how the last run went and leads to the step that failed', async () => {
  useGraphStore.setState({
    nodes: ['Write', 'Reply'].map((name) => ({
      id: `Agent:${name}`,
      position: { x: 0, y: 0 },
      data: { label: Operator.Agent, name, form: {} },
    })) as unknown as RAGFlowNodeType[],
  })
  const finished = (node: string, error: string | null) => [
    {
      event: NodeMessageEventType.NodeFinished,
      data: { component_id: node, error },
    },
  ]
  useLastRun.setState({
    events: {
      'Agent:Write': finished('Agent:Write', 'rate limit'),
      'Agent:Reply': finished('Agent:Reply', null),
      // Deleted since the run.
      'Agent:Gone': finished('Agent:Gone', 'rate limit'),
    } as never,
  })
  await render({
    run: {
      ...idle,
      status: AgentRuntimeStatus.ERROR,
      lastRunAt: Date.now(),
      lastError: 'The provider refused the request',
      hasLogs: true,
      messageCount: 2,
    },
  })
  expect(headings()).toEqual(['Last run'])
  const text = document.body.textContent
  expect(text).toContain('Failed')
  expect(text).toContain('The provider refused the request')
  expect(text?.match(/“\w+” failed/g)).toEqual(['“Write” failed'])
  await click('“Write” failed')
  expect(useCanvasState.getState().inspected).toMatchObject({
    nodeId: 'Agent:Write',
  })
  await click('Run log')
  await click('View conversation')
  expect(onOpenRuntime.mock.calls).toEqual([
    [RuntimeWorkbenchView.LOG],
    [RuntimeWorkbenchView.CONVERSATION],
  ])
})

it('opens the result of a pipeline', async () => {
  await render({
    run: {
      status: AgentRuntimeStatus.SUCCESS,
      currentView: PipelineWorkbenchView.LOG,
      lastRunAt: Date.now(),
      hasLogs: true,
      outputAvailable: true,
      messageCount: 0,
    },
  })
  await click('Processing steps')
  await click('Result')
  expect(onOpenRuntime.mock.calls).toEqual([
    [PipelineWorkbenchView.LOG],
    [PipelineWorkbenchView.OUTPUT],
  ])
})

it('comes by itself with something to tell, never while editing, and stays away once closed', async () => {
  let overview!: ReturnType<typeof useEditorOverview>
  const closeRun = vi.fn()
  function Editor(props: { worthReading?: boolean; ran?: boolean }) {
    overview = useEditorOverview({
      worthReading: props.worthReading,
      ran: !!props.ran,
      closeRun,
    })
    return <button data-overview-toggle="">toggle</button>
  }
  await view.render(<Editor />)
  expect(overview.open).toBe(false)
  await view.render(<Editor worthReading />)
  expect(overview).toMatchObject({ open: true, shown: true })

  // A run panel stands where it is: the button brings it back.
  await act(async () => overview.setCovered(true))
  expect(overview.shown).toBe(false)
  await act(async () => overview.toggle())
  expect(closeRun).toHaveBeenCalledOnce()
  expect(useCanvasState.getState().dismissals).toBe(1)
  await act(async () => overview.setCovered(false))
  expect(overview.shown).toBe(true)

  await act(async () => overview.close())
  expect(overview.open).toBe(false)
  expect(document.activeElement?.textContent).toBe('toggle')
  await view.cleanup()
  await view.render(<Editor worthReading ran />)
  expect(overview.open).toBe(false)
  await act(async () => overview.toggle())
  await view.cleanup()

  // Nothing to say at first: a problem made while editing does not move the canvas.
  await view.render(<Editor worthReading={false} />)
  expect(overview.open).toBe(false)
  await view.render(<Editor worthReading />)
  expect(overview.open).toBe(false)
  await view.render(<Editor worthReading ran />)
  expect(overview.open).toBe(true)
})
