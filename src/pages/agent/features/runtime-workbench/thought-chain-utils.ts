import { fixedChunkers } from '../../constant/fixed-chunkers'
import isEqual from 'lodash/isEqual.js'
import type { TFunction } from 'i18next'
import { Operator } from '../../constant'
import type { INodeData, INodeEvent } from '../../hooks/use-node-loading'
import {
  buildRuntimeToolCalls,
  isRuntimeToolEvent,
  type RuntimeToolCall,
} from './runtime-tool-calls'

const ACTION_LABEL_KEY_MAP = {
  action: 'agent.runtimePanel.thoughtChain.actions.action',
  tool: 'agent.runtimePanel.thoughtChain.actions.tool',
  control: 'agent.runtimePanel.thoughtChain.actions.control',
  data: 'agent.runtimePanel.thoughtChain.actions.data',
  system: 'agent.runtimePanel.thoughtChain.actions.system',
} as const

const NODE_NAME_KEY_MAP = {
  begin: 'agent.runtimePanel.thoughtChain.nodeNames.begin',
  workflowFinished:
    'agent.runtimePanel.thoughtChain.nodeNames.workflowFinished',
  error: 'agent.runtimePanel.thoughtChain.nodeNames.error',
  event: 'agent.runtimePanel.thoughtChain.nodeNames.event',
} as const

type RuntimeThoughtChainActionKind = keyof typeof ACTION_LABEL_KEY_MAP

export interface RuntimeThoughtChainNode {
  key: string
  componentId: string
  /** Name from the run data (component name, id or event name). */
  componentName: string
  /** i18n key for a fallback name when the run data carries none. */
  componentNameKey?: (typeof NODE_NAME_KEY_MAP)[keyof typeof NODE_NAME_KEY_MAP]
  componentType?: string
  actionKind: RuntimeThoughtChainActionKind
  actionLabelKey: (typeof ACTION_LABEL_KEY_MAP)[RuntimeThoughtChainActionKind]
  eventName: string
  eventCount: number
  status: 'loading' | 'success' | 'error' | 'abort'
  blink: boolean
  elapsedTime?: number
  inputs?: unknown
  outputs?: unknown
  thoughts?: string
  error?: string
  /** The tools this step called, in the order the calls started. */
  tools: RuntimeToolCall[]
  /** What the run said about how this step is set up, for its builder. */
  warnings: RuntimeStepWarning[]
}

/**
 * A `node_warning` event: the step ran, without something its builder gave
 * it. The shape is the AI SDK's call warning.
 */
export interface RuntimeStepWarning {
  type: 'unsupported'
  feature: 'tools'
  model?: string
}

const isRuntimeWarningEvent = (event: string) => event === 'node_warning'

function stepWarnings(events: INodeEvent[]): RuntimeStepWarning[] {
  const warnings: RuntimeStepWarning[] = []
  for (const { event, data } of events) {
    if (!isRuntimeWarningEvent(event)) continue
    const { type, feature, model } = data as Record<string, unknown>
    // A warning this client has no words for is not shown as another one.
    if (type !== 'unsupported' || feature !== 'tools') continue
    const named = typeof model === 'string' && model ? model : undefined
    if (!warnings.some((warning) => warning.model === named))
      warnings.push({ type, feature, ...(named && { model: named }) })
  }
  return warnings
}

const TOOL_COMPONENT_TYPES = new Set<string>([
  Operator.Retrieval,
  Operator.Tool,
  Operator.DuckDuckGo,
  Operator.Wikipedia,
  Operator.PubMed,
  Operator.BGPT,
  Operator.DeepL,
  Operator.ArXiv,
  Operator.Google,
  Operator.Bing,
  Operator.GoogleScholar,
  Operator.GitHub,
  Operator.SearXNG,
  Operator.KeenableSearch,
  Operator.QueritSearch,
  Operator.TavilySearch,
  Operator.TavilyExtract,
  Operator.ImageGeneration,
  Operator.AkShare,
  Operator.QWeather,
  Operator.WenCai,
  Operator.YahooFinance,
  Operator.Crawler,
  Operator.Invoke,
  Operator.Email,
])

const CONTROL_COMPONENT_TYPES = new Set<string>([
  Operator.Categorize,
  Operator.Switch,
  Operator.Relevant,
  Operator.Iteration,
  Operator.IterationStart,
  Operator.Loop,
  Operator.LoopStart,
  Operator.ExitLoop,
  Operator.UserFillUp,
  Operator.WaitingDialogue,
])

const DATA_COMPONENT_TYPES = new Set<string>([
  Operator.ExeSQL,
  Operator.StringTransform,
  Operator.DocGenerator,
  Operator.HTMLReport,
  Operator.ExcelProcessor,
  Operator.DataOperations,
  Operator.ListOperations,
  Operator.VariableAssigner,
  Operator.VariableAggregator,
  Operator.File,
  Operator.Parser,
  Operator.Tokenizer,
  Operator.TokenChunker,
  Operator.TitleChunker,
  ...fixedChunkers,
  Operator.Compiler,
  Operator.Extractor,
])

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null
}

const resolveActionKind = (
  componentType?: string,
): RuntimeThoughtChainNode['actionKind'] => {
  if (
    !componentType ||
    componentType === Operator.Begin ||
    componentType === Operator.Message
  ) {
    return 'system'
  }

  if (TOOL_COMPONENT_TYPES.has(componentType)) {
    return 'tool'
  }

  if (CONTROL_COMPONENT_TYPES.has(componentType)) {
    return 'control'
  }

  if (DATA_COMPONENT_TYPES.has(componentType)) {
    return 'data'
  }

  return 'action'
}

const getNodeDisplayName = (
  data: INodeData,
  event: string,
): Pick<RuntimeThoughtChainNode, 'componentName' | 'componentNameKey'> => {
  if (data.component_name) {
    return { componentName: data.component_name }
  }

  if (data.component_id === 'begin') {
    return { componentName: '', componentNameKey: NODE_NAME_KEY_MAP.begin }
  }

  if (data.component_id) {
    return { componentName: data.component_id }
  }

  if (event === 'workflow_finished') {
    return {
      componentName: '',
      componentNameKey: NODE_NAME_KEY_MAP.workflowFinished,
    }
  }

  if (event === 'error') {
    return { componentName: '', componentNameKey: NODE_NAME_KEY_MAP.error }
  }

  return event
    ? { componentName: event }
    : { componentName: '', componentNameKey: NODE_NAME_KEY_MAP.event }
}

export const resolveRuntimeThoughtNodeName = (
  node: Pick<RuntimeThoughtChainNode, 'componentName' | 'componentNameKey'>,
  t: TFunction,
) => (node.componentNameKey ? t(node.componentNameKey) : node.componentName)

const collectNodeField = (
  nodeEvents: Array<{ data: INodeData }>,
  field: 'inputs' | 'outputs',
) => {
  const values = nodeEvents
    .map((item) => item.data[field])
    .filter((value) => value !== undefined && value !== null)

  if (values.length === 0) {
    return undefined
  }

  // Start and finish can report the same query. Preserve changes and
  // outputs, and only compare snapshots within one node invocation.
  if (
    values.length === 1 ||
    (field === 'inputs' && values.length === 2 && isEqual(values[0], values[1]))
  ) {
    return values[0]
  }

  return values
}

const collectNodeThoughts = (nodeEvents: Array<{ data: INodeData }>) => {
  const thoughts: string[] = []

  nodeEvents.forEach((event) => {
    if (typeof event.data.thoughts === 'string' && event.data.thoughts.trim()) {
      thoughts.push(event.data.thoughts)
    }

    const trace = Array.isArray(event.data.trace) ? event.data.trace : []
    trace.forEach((row) => {
      if (
        isRecord(row) &&
        typeof row.message === 'string' &&
        row.message.trim()
      ) {
        thoughts.push(row.message)
      }
    })
  })

  return thoughts.length ? Array.from(new Set(thoughts)).join('\n') : undefined
}

export function runtimeStepError(data: unknown) {
  if (!isRecord(data)) return
  if (typeof data.error === 'string' && data.error.trim()) return data.error
  const reported = isRecord(data.outputs) ? data.outputs._ERROR : undefined
  if (typeof reported === 'string' && reported.trim()) return reported
  return undefined
}

const getNodeError = (nodeEvents: Array<{ data: INodeData }>) => {
  for (const { data } of nodeEvents) {
    const error = runtimeStepError(data)
    if (error) return error
  }
  return undefined
}

export function shouldStoreRuntimeThoughtEvent(
  event: string,
  data?: INodeData,
) {
  return (
    event === 'node_started' ||
    event === 'node_finished' ||
    event === 'workflow_finished' ||
    event === 'error' ||
    Boolean(data?.component_id) ||
    (isRuntimeToolEvent(event) && Boolean(data?.call_id))
  )
}

export function buildRuntimeThoughtChainNodes(
  events: INodeEvent[] = [],
  running = false,
): RuntimeThoughtChainNode[] {
  // A loop may start a second invocation of a completed node. Keep those
  // invocations separate so an earlier success never completes a newer one.
  type Invocation = [INodeEvent, ...INodeEvent[]]
  const groups: Invocation[] = []
  const latest = new Map<string, Invocation>()
  const hasNodes = events.some(
    ({ event }) => event === 'node_started' || event === 'node_finished',
  )
  for (const item of events) {
    const { event, data } = item
    if (!shouldStoreRuntimeThoughtEvent(event, data)) continue
    const id = data.component_id
    const previous = id ? latest.get(id) : undefined
    if (isRuntimeToolEvent(event) || isRuntimeWarningEvent(event)) {
      // A tool call belongs to the step that made it, and a warning to the
      // step it is about; neither is a step.
      previous?.push(item)
      continue
    }
    if (
      previous &&
      !(
        event === 'node_started' &&
        previous.some(
          (step) => step.event === 'node_finished' || step.event === 'error',
        )
      )
    ) {
      previous.push(item)
      continue
    }
    // Completed workflows summarize the nodes. Keep a separate terminal
    // error when it is the only evidence of a failure.
    if (
      hasNodes &&
      event !== 'node_started' &&
      event !== 'node_finished' &&
      event !== 'error' &&
      !getNodeError([item])
    )
      continue
    const last = groups.at(-1)
    if (
      !id &&
      event === 'error' &&
      last?.[0]?.event === 'error' &&
      !last[0].data.component_id
    ) {
      last.push(item)
      continue
    }
    const group: Invocation = [item]
    groups.push(group)
    if (id) latest.set(id, group)
  }

  return groups.map((group, index) => {
    // A group opens with an event of the step itself; its tool calls follow.
    const item = group[0]
    // A failed tool call is the step's to recover from, not the step's failure.
    const nodeEvents = group.filter(
      ({ event }) =>
        !isRuntimeToolEvent(event) && !isRuntimeWarningEvent(event),
    )
    const componentId =
      item.data.component_id || `${item.event || 'event'}-${index}`
    const finishedEvent = nodeEvents.find(
      (event) => event.event === 'node_finished',
    )
    const error = getNodeError(nodeEvents)
    const componentType =
      item.data.component_type ?? finishedEvent?.data.component_type
    const actionKind = resolveActionKind(componentType)
    const status =
      error || nodeEvents.some(({ event }) => event === 'error')
        ? 'error'
        : finishedEvent || item.event === 'workflow_finished'
          ? 'success'
          : running
            ? 'loading'
            : 'abort'

    return {
      key: `${index}:${componentId}`,
      componentId,
      ...getNodeDisplayName(item.data, item.event),
      componentType,
      actionKind,
      actionLabelKey: ACTION_LABEL_KEY_MAP[actionKind],
      eventName: item.event,
      eventCount: nodeEvents.length,
      status,
      blink: status === 'loading',
      elapsedTime:
        typeof finishedEvent?.data.elapsed_time === 'number'
          ? finishedEvent.data.elapsed_time
          : undefined,
      inputs: collectNodeField(nodeEvents, 'inputs'),
      outputs: collectNodeField(nodeEvents, 'outputs'),
      thoughts: collectNodeThoughts(nodeEvents),
      error,
      tools: buildRuntimeToolCalls(group, status === 'loading'),
      warnings: stepWarnings(group),
    }
  })
}
