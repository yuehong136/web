import {
  AgentCanvasCategory,
  AgentCanvasType,
  type AgentDsl,
  type AgentGraph,
} from '@/types/agent'
import {
  deserializeDslToGraph,
  getOperatorDefinition,
  inferCanvasTypeFromGraph,
  serializeGraphToDsl,
} from '../operators'
import { Operator } from '../constant'
import { parseDslPayload } from '../adapters/flow'

export type Snapshot = {
  graph: AgentGraph
  variables: NonNullable<AgentDsl['variables']>
  globals: Record<string, unknown>
}

export function record(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value)
}

function identity(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !['__proto__', 'constructor', 'prototype'].includes(value)
  )
}

function hasValidGraph(graph: AgentGraph) {
  if (
    !Array.isArray(graph?.nodes) ||
    !graph.nodes.length ||
    !Array.isArray(graph.edges)
  )
    return false
  const ids = new Set<string>()
  for (const node of graph.nodes) {
    if (
      !identity(node?.id) ||
      ids.has(node.id) ||
      !identity(node.data?.label) ||
      (node.data.name != null && typeof node.data.name !== 'string') ||
      (node.data.form != null && !record(node.data.form))
    )
      return false
    ids.add(node.id)
  }
  return (
    graph.nodes.every((node) => !node.parentId || ids.has(node.parentId)) &&
    graph.edges.every(
      (edge) =>
        ids.has(edge?.source) &&
        ids.has(edge?.target) &&
        (edge.sourceHandle == null || typeof edge.sourceHandle === 'string') &&
        (edge.targetHandle == null || typeof edge.targetHandle === 'string'),
    )
  )
}

export function hasValidComponents(dsl: Partial<AgentDsl>) {
  const { components } = dsl
  if (!record(components)) return false
  const entries = Object.entries(components)
  return (
    entries.length > 0 &&
    entries.every(
      ([id, component]) =>
        identity(id) &&
        identity(component?.obj?.component_name) &&
        record(component.obj.params) &&
        [component.upstream, component.downstream].every(
          (list) =>
            Array.isArray(list) &&
            list.every(
              (other) => identity(other) && Object.hasOwn(components, other),
            ),
        ),
    )
  )
}

/** Check before migration. The editor intentionally creates a Begin node for
 * an empty canvas. A missing or broken checkpoint must never do that. */
export function readSnapshot(raw: unknown): Snapshot | null {
  try {
    const dsl =
      typeof raw === 'string'
        ? parseDslPayload(raw)
        : (raw as Partial<AgentDsl> | undefined)
    if (
      !dsl ||
      (dsl.graph !== undefined
        ? !dsl.graph || !hasValidGraph(dsl.graph)
        : !hasValidComponents(dsl))
    )
      return null
    const { graph } = deserializeDslToGraph(dsl)
    if (!hasValidGraph(graph)) return null
    return snapshotFields(dsl, graph)
  } catch {
    return null
  }
}

export function snapshotFields(
  dsl: Partial<AgentDsl>,
  graph: AgentGraph,
): Snapshot | null {
  // Older templates such as data_analysis_beginner_assistant serialize an
  // empty variable map as []. A nonempty list has no stable variable keys.
  let variables = dsl.variables ?? {}
  if (Array.isArray(variables) && variables.length === 0) variables = {}
  if (!record(variables)) return null
  if (dsl.globals != null && !record(dsl.globals)) return null
  return {
    graph,
    variables,
    globals: Object.fromEntries(
      Object.entries(dsl.globals ?? {}).filter(
        ([key]) => !key.startsWith('sys.'),
      ),
    ),
  }
}

// A stored agent can contain an older chunking step. Only canvases
// without a declared start node need to infer the kind from their steps.
export function snapshotKind({ graph }: Snapshot) {
  const agent = graph.nodes.some((node) => node.data.label === Operator.Begin)
  const pipeline = graph.nodes.some((node) => node.data.label === Operator.File)
  if (agent && pipeline) return null
  if (agent) return AgentCanvasType.AGENT
  if (pipeline) return AgentCanvasType.PIPELINE
  return inferCanvasTypeFromGraph(graph)
}

export function readVersion(
  raw: unknown,
  canvasId: string,
  versionId: string,
  pipeline = false,
) {
  const category = pipeline
    ? AgentCanvasCategory.INGESTION
    : AgentCanvasCategory.AGENT
  if (
    !record(raw) ||
    raw.id !== versionId ||
    raw.user_canvas_id !== canvasId ||
    (raw.canvas_category != null && raw.canvas_category !== category)
  )
    return null
  const snapshot = readSnapshot(raw.dsl)
  const kind = pipeline ? AgentCanvasType.PIPELINE : AgentCanvasType.AGENT
  return snapshot && snapshotKind(snapshot) === kind ? snapshot : null
}

export function isAgentSnapshot(snapshot: Snapshot) {
  const { graph } = snapshot
  return (
    inferCanvasTypeFromGraph(graph) === AgentCanvasType.AGENT &&
    graph.nodes.some((node) => node.data.label === Operator.Begin) &&
    graph.nodes.every((node) => {
      const meta = getOperatorDefinition(node.data.label)
      return meta?.type === node.data.label && meta.mode !== 'pipeline'
    })
  )
}

function normalizedKey(key: string) {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '')
}

const credential =
  /token$|^tokens$|(?:password|passwd|passphrase|secret|apikey|accesskey(?:id)?|privatekey|passwordhash|clientsecret|authkey|connectionstring|username|apikeyvalue|credential|authorization|cookie|signature|tokenvalue|bearer|sessionid|userid|sharedid|beta|userjwt|webhookurl|uploadurl|fileurl|signedurl|shareurl|sharelink|fileid|fileref|uploadid|attachmentid)s?$/
const temporary =
  /^(?:attachments?|uploads?|files?|fileurls?|history|messages|answer|output|(?:model|llm|tool|raw|last|debug|run)(?:outputs?|responses?|results?)|debug|trace|reasoning|runtime|lastrun|results?|responsebody|logs|widgetsettings|shared|published|release|ownerid|uploadrefs?|session|debugdata|runid)$/
const secretText =
  /(?:\bBearer\s+\S+|\bAuthorization:\s*Basic\s+\S+|-----BEGIN [\w ]*PRIVATE KEY|\bsk-[\w-]{12,}|https?:\/\/[^/\s@:]+:[^/\s@]+@|[?&](?:token|auth|beta|signature|access_token|api_key|shared_id|x-amz-signature)=|^(?:data|blob):)/i

/** Keep declarations, nested structured schemas and iteration refs. Values
 * and samples may contain actual model or tool output. */
function schema(value: unknown): unknown {
  if (!record(value)) return {}
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    // File pipeline operators require their declared empty collection.
    // A populated output belongs to the run and never travels in a file.
    if (key === 'value' && Array.isArray(item) && item.length === 0)
      result[key] = []
    else if (key === 'properties') result[key] = outputSchema(item)
    else if (key === 'items' || key === 'schema') result[key] = schema(item)
    else if (
      [
        'type',
        'ref',
        'description',
        'enum',
        'required',
        'additionalProperties',
      ].includes(key)
    )
      result[key] = cleanConfig(item)
  }
  return result
}

function outputSchema(value: unknown) {
  if (!record(value)) return {}
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, entry]) =>
      identity(name) && record(entry) && (entry.type || entry.properties)
        ? [[name, schema(entry)]]
        : [],
    ),
  )
}

/** The only values exposed by the diff are display names and known scalar
 * settings. Copy and download additionally drop credentials and runtime data. */
export function cleanConfig(value: unknown, inputName?: string): unknown {
  // A declared input can be keyed by its credential name with no name in
  // the definition itself. Preserve the declaration but never the default.
  const privateInput = inputName && credential.test(normalizedKey(inputName))
  if (privateInput && !record(value)) return ''
  if (Array.isArray(value)) return value.map((item) => cleanConfig(item))
  if (typeof value === 'string') return secretText.test(value) ? '' : value
  if (!record(value)) return value
  const sensitiveEntry =
    privateInput ||
    [value.key, value.name].some(
      (name) =>
        typeof name === 'string' && credential.test(normalizedKey(name)),
    )
  const privateValue =
    typeof value.type === 'string' &&
    /^(?:file|files|image|attachment|upload|password|secret|token)$/i.test(
      value.type,
    )
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    const field = normalizedKey(key)
    if (!identity(key) || field === 'authkey' || temporary.test(field)) continue
    if (field === 'inputs' && record(item)) {
      result[key] = Object.fromEntries(
        Object.entries(item)
          .filter(([name]) => identity(name))
          .map(([name, definition]) => [name, cleanConfig(definition, name)]),
      )
    } else if (field === 'outputs') result[key] = outputSchema(item)
    else if (field === 'headers' && typeof item === 'string') result[key] = '{}'
    else if (
      ((privateValue || sensitiveEntry) &&
        ['value', 'defaultvalue', 'default'].includes(field)) ||
      credential.test(field) ||
      field === 'headers' ||
      field === 'proxy'
    ) {
      result[key] = Array.isArray(item) ? [] : record(item) ? {} : ''
    } else result[key] = cleanConfig(item)
  }
  return result
}

export function exportGraph(snapshot: Snapshot): AgentGraph {
  const { nodes, edges } = snapshot.graph
  return {
    nodes: nodes.map(({ id, type, position, parentId, data }, index) => ({
      id,
      type,
      position:
        Number.isFinite(position?.x) && Number.isFinite(position?.y)
          ? { x: position.x, y: position.y }
          : { x: index * 280, y: 120 },
      parentId,
      ...(parentId ? { extent: 'parent' as const } : {}),
      data: {
        name: data.name,
        label: data.label,
        form: cleanConfig(data.form),
      },
    })),
    edges: edges.map(
      ({ id, source, target, sourceHandle, targetHandle, type }, index) => ({
        id: id || 'edge-' + index,
        source,
        target,
        sourceHandle,
        targetHandle,
        type,
      }),
    ),
  }
}

/** Rebuild components from the chosen version's graph only. No base DSL,
 * canvas metadata, widget settings, execution state or global values travel. */
export function privateCopy(
  snapshot: Snapshot,
  category: AgentCanvasCategory = AgentCanvasCategory.AGENT,
): AgentDsl {
  const valid =
    category === AgentCanvasCategory.AGENT
      ? isAgentSnapshot(snapshot)
      : category === AgentCanvasCategory.INGESTION &&
        snapshot.graph.nodes.some(
          (node) => node.data.label === Operator.File,
        ) &&
        snapshot.graph.nodes.every(
          (node) =>
            getOperatorDefinition(node.data.label)?.type === node.data.label,
        )
  if (!valid) throw new Error('Unsupported checkpoint')
  return sanitizedDsl(snapshot)
}

/** No per-run system values or conversation state cross a file boundary. */
export function buildPortableDsl(snapshot: Snapshot): AgentDsl {
  return { ...sanitizedDsl(snapshot), globals: {} }
}

function sanitizedDsl(snapshot: Snapshot): AgentDsl {
  const graph = exportGraph(snapshot)
  // A new webhook URL must receive its own explicit access decision.
  for (const { data } of graph.nodes) {
    if (
      data.label === Operator.Begin &&
      record(data.form) &&
      record(data.form.security)
    )
      delete data.form.security.allow_anonymous
  }
  const globalVariables = Object.fromEntries(
    Object.entries(snapshot.variables)
      .filter(
        ([key, entry]) =>
          identity(key) && !key.startsWith('sys.') && record(entry),
      )
      .map(([key, { name, type, required }]) => [
        key,
        {
          name:
            typeof name === 'string' && !secretText.test(name)
              ? name
              : undefined,
          type:
            typeof type === 'string' && !secretText.test(type)
              ? type
              : undefined,
          required: typeof required === 'boolean' ? required : undefined,
        },
      ]),
  )
  const dsl = serializeGraphToDsl({ graph, globalVariables })
  // The serializer merges operator defaults, including headers and outputs.
  for (const component of Object.values(dsl.components)) {
    component.obj.params = cleanConfig(component.obj.params) as Record<
      string,
      unknown
    >
  }
  return dsl
}
