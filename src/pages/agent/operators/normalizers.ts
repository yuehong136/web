import type { AgentGraphNode } from '@/types/agent'
import { buildCategorizeListFromObject } from '../utils'
import {
  AgentDialogueMode,
  AgentGlobalsSysQueryWithBrace,
  WebhookSecurityAuthType,
  Operator,
  type Operator as OperatorType,
} from '../constant'
import { prepareListOperationsForm } from '../form/list-operations/utils'
import {
  normalizeExtractorFormForStore,
  serializeExtractorFormForDsl,
} from '../form/extractor/utils'
import {
  normalizeInvokeFormForStore,
  serializeInvokeFormForDsl,
} from '../form/invoke/utils'
import {
  normalizeIterationOutputItems,
  buildIterationOutputs,
} from '../form/iteration/utils'
import {
  normalizeParserFormForStore,
  serializeParserFormForDsl,
  restoreParserForm,
} from '../form/parser/families'
import {
  cleanRetrievalParams,
  normalizeRetrievalFormForStore,
  serializeRetrievalFormForDsl,
} from '../form/retrieval/utils'
import {
  normalizeTitleChunkerFormForStore,
  serializeTitleChunkerFormForDsl,
} from '../form/title-chunker/utils'
import {
  normalizeTokenChunkerFormForStore,
  serializeTokenChunkerFormForDsl,
} from '../form/token-chunker/utils'
import {
  buildVariableAggregatorOutputs,
  normalizeVariableAggregatorGroups,
} from '../form/variable-aggregator/utils'
import { normalizeVariableReference } from '../form/components/query-variable-utils'
import type { QueryVariableOptionGroup } from '../form/components/query-variable-utils'

type FormRecord = Record<string, unknown>

function normalizeIterationFormForStore(form: FormRecord = {}) {
  return {
    ...form,
    items_ref: normalizeVariableReference(form.items_ref as string | undefined),
    output_items: normalizeIterationOutputItems(
      form.output_items || form.outputs,
    ),
    outputs:
      form.outputs && typeof form.outputs === 'object' ? form.outputs : {},
  }
}

function serializeIterationFormForDsl(form: FormRecord = {}) {
  const outputItems = normalizeIterationOutputItems(
    form.output_items || form.outputs,
  )
  const rest = { ...form }
  delete rest.output_items

  return {
    ...rest,
    items_ref: normalizeVariableReference(form.items_ref as string | undefined),
    outputs: buildIterationOutputs(outputItems),
  }
}

function normalizeVariableAggregatorFormForStore(form: FormRecord = {}) {
  return {
    ...form,
    groups: normalizeVariableAggregatorGroups(form.groups),
  }
}

function serializeVariableAggregatorFormForDsl(form: FormRecord = {}) {
  return {
    ...form,
    groups: normalizeVariableAggregatorGroups(form.groups),
  }
}

function normalizeSwitchFormForStore(form: FormRecord = {}) {
  const conditions = Array.isArray(form.conditions)
    ? form.conditions.map((condition) => {
        if (!condition || typeof condition !== 'object') {
          return condition
        }

        return {
          ...condition,
          items: Array.isArray((condition as { items?: unknown[] }).items)
            ? (condition as { items: unknown[] }).items.map((item) => {
                if (!item || typeof item !== 'object') {
                  return item
                }

                return {
                  ...item,
                  cpn_id: normalizeVariableReference(
                    (item as { cpn_id?: string }).cpn_id,
                  ),
                }
              })
            : [],
        }
      })
    : []

  return {
    ...form,
    conditions,
  }
}

function normalizeStringTransformFormForStore(form: FormRecord = {}) {
  return {
    ...form,
    split_ref: normalizeVariableReference(form.split_ref as string | undefined),
  }
}

function normalizeListOperationsFormForStore(form: FormRecord = {}) {
  return {
    ...prepareListOperationsForm(form),
    query: normalizeVariableReference(form.query as string | undefined),
  }
}

function normalizeBeginSecurity(form: FormRecord = {}) {
  if (!form.security || typeof form.security !== 'object') return form
  const security = { ...(form.security as FormRecord) }
  if (
    form.mode !== AgentDialogueMode.Webhook ||
    security.auth_type !== WebhookSecurityAuthType.None ||
    security.allow_anonymous !== true
  )
    delete security.allow_anonymous
  return { ...form, security }
}

// Older Wikipedia pickers saved the generic code for the Bokmål option.
function normalizeWikipedia(form: FormRecord = {}) {
  return form.language === 'no' ? { ...form, language: 'nb' } : form
}

function normalizeAgentTool(tool: AgentToolEntry) {
  if (tool?.component_name === Operator.Retrieval && tool.params)
    return { ...tool, params: cleanRetrievalParams(tool.params) }
  return tool?.component_name === Operator.Wikipedia && tool.params
    ? { ...tool, params: normalizeWikipedia(tool.params) }
    : tool
}

function normalizeTokenizer(form: FormRecord = {}) {
  // Embeddings belong to the dataset. Keep other saved tokenizer options.
  const normalized = { ...form }
  delete normalized.embedding_model
  if (form.setups && typeof form.setups === 'object') {
    const setups: FormRecord = Array.isArray(form.setups)
      ? {}
      : { ...form.setups }
    delete setups.embedding_model
    normalized.setups = setups
  }
  return normalized
}

function restoreOperatorForm(
  operator: OperatorType,
  graph: FormRecord | undefined,
  component: FormRecord | undefined,
) {
  if (operator === Operator.Iteration || operator === Operator.Extractor)
    return { ...component, ...graph }
  if (operator === Operator.Parser) return restoreParserForm(graph, component)
  if (operator !== Operator.Tokenizer) return graph ?? component
  const restored = { ...component, ...graph }
  const fallback = component?.setups
  if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
    const setup = normalizeTokenizer(restored).setups
    if (setup && typeof setup === 'object' && !Array.isArray(setup))
      restored.setups = { ...fallback, ...setup }
  }
  return restored
}

// Migrate persisted selections before applying editor defaults. An explicit
// empty selection must win even when a stale snapshot has both fields.
function restoreDatasetSelection(form: FormRecord): FormRecord {
  if (!('kb_ids' in form)) return form
  const { kb_ids, ...current } = form
  if (!('dataset_ids' in current)) current.dataset_ids = kb_ids
  return current
}

function restoreAgentTools(owner: string, entries: AgentToolEntry[]) {
  const ids = new Set(entries.map((tool) => tool?.id))
  return entries
    .filter((tool) => tool?.component_name !== Operator.Agent)
    .map((tool, index) => {
      if (!tool?.component_name) return tool
      let restored = tool
      if (!tool.id) {
        // Old copies of built-ins had no tool IDs. Derive one only on
        // hydration, so reordering or removing other tools never renames it.
        const base = `${tool.component_name}:${owner.replace(/^Agent:/, '')}_${index + 1}`
        let id = base
        for (let i = 2; ids.has(id); i++) id = `${base}_${i}`
        ids.add(id)
        restored = { ...tool, id }
      }
      return tool.component_name === Operator.Retrieval && tool.params
        ? { ...restored, params: restoreDatasetSelection(tool.params) }
        : restored
    })
}

export function normalizeComponentFormForGraph(
  owner: string,
  operator: OperatorType,
  form?: FormRecord,
  component?: FormRecord,
): FormRecord {
  const nextForm = { ...restoreOperatorForm(operator, form, component) }

  if (operator === Operator.Retrieval) return restoreDatasetSelection(nextForm)

  if (operator === Operator.Agent && Array.isArray(nextForm.tools)) {
    nextForm.tools = restoreAgentTools(
      owner,
      nextForm.tools as AgentToolEntry[],
    )
  }

  if (
    operator === Operator.Categorize &&
    !Array.isArray(nextForm.items) &&
    nextForm.category_description &&
    typeof nextForm.category_description === 'object'
  ) {
    nextForm.items = buildCategorizeListFromObject(
      nextForm.category_description as Record<string, never>,
    )
  }

  return nextForm
}

const storeNormalizers: Partial<
  Record<OperatorType, (form?: FormRecord) => FormRecord>
> = {
  [Operator.Begin]: normalizeBeginSecurity,
  [Operator.Wikipedia]: normalizeWikipedia,
  [Operator.Agent]: (form = {}) =>
    Array.isArray(form.tools)
      ? { ...form, tools: form.tools.map(normalizeAgentTool) }
      : form,
  [Operator.Retrieval]: normalizeRetrievalFormForStore,
  [Operator.Iteration]: normalizeIterationFormForStore,
  [Operator.Invoke]: normalizeInvokeFormForStore,
  [Operator.VariableAggregator]: normalizeVariableAggregatorFormForStore,
  [Operator.Parser]: normalizeParserFormForStore,
  [Operator.Tokenizer]: normalizeTokenizer,
  [Operator.TokenChunker]: normalizeTokenChunkerFormForStore,
  [Operator.TitleChunker]: normalizeTitleChunkerFormForStore,
  [Operator.Extractor]: normalizeExtractorFormForStore,
  [Operator.Switch]: normalizeSwitchFormForStore,
  [Operator.StringTransform]: normalizeStringTransformFormForStore,
  [Operator.ListOperations]: normalizeListOperationsFormForStore,
}

function serializePubMedForm({ email, ...params }: FormRecord = {}) {
  return typeof email === 'string' && email.trim()
    ? { ...params, email: email.trim() }
    : params
}

export type AgentToolEntry = {
  component_name?: string
  id?: string
  name?: string
  params?: FormRecord
}

// A saved canvas carries both the editable graph and executable components.
// The same normalization must apply even if the user never opened the form.
export function normalizePersistedNode(node: AgentGraphNode): AgentGraphNode {
  const { label, form } = node.data
  if (!form || (label !== Operator.Retrieval && label !== Operator.Agent))
    return node
  const current = normalizeOperatorFormForStore(label, form as FormRecord)
  return { ...node, data: { ...node.data, form: current } }
}

export function serializeAgentTools(tools: unknown): AgentToolEntry[] {
  if (!Array.isArray(tools)) return []
  return (tools as AgentToolEntry[])
    .filter((tool) => tool?.component_name !== Operator.Agent)
    .map(serializeAgentTool)
}

function serializeAgentTool(tool: AgentToolEntry): AgentToolEntry {
  return tool?.component_name === Operator.PubMed && tool.params
    ? { ...tool, params: serializePubMedForm(tool.params) }
    : normalizeAgentTool(tool)
}

function serializeDocument(form: FormRecord = {}) {
  // Keep hidden controls in the editor when switching back to PDF or DOCX.
  // Unsupported decoration settings must not reach a text or HTML writer.
  switch (form.output_format) {
    case 'html':
      return { ...form, add_page_numbers: false }
    case 'markdown':
    case 'txt':
      return { ...form, add_page_numbers: false, watermark_text: '' }
    default:
      return form
  }
}

function serializeExeSql(form: FormRecord = {}) {
  return typeof form.sql === 'string' && !form.sql.trim()
    ? { ...form, sql: AgentGlobalsSysQueryWithBrace }
    : form
}

const dslNormalizers: Partial<
  Record<OperatorType, (form?: FormRecord) => FormRecord>
> = {
  [Operator.DocGenerator]: serializeDocument,
  [Operator.ExeSQL]: serializeExeSql,
  [Operator.Retrieval]: serializeRetrievalFormForDsl,
  [Operator.PubMed]: serializePubMedForm,
  [Operator.Iteration]: serializeIterationFormForDsl,
  [Operator.Invoke]: serializeInvokeFormForDsl,
  [Operator.VariableAggregator]: serializeVariableAggregatorFormForDsl,
  [Operator.Parser]: serializeParserFormForDsl,
  [Operator.Tokenizer]: normalizeTokenizer,
  [Operator.TokenChunker]: serializeTokenChunkerFormForDsl,
  [Operator.TitleChunker]: serializeTitleChunkerFormForDsl,
  [Operator.Extractor]: serializeExtractorFormForDsl,
}

export function normalizeOperatorFormForStore(
  operator: OperatorType,
  form?: FormRecord,
) {
  return (storeNormalizers[operator] || ((value?: FormRecord) => value || {}))(
    form,
  )
}

export function normalizeOperatorFormForDsl(
  operator: OperatorType,
  form?: FormRecord,
) {
  if (
    form &&
    (operator === Operator.Agent || operator === Operator.Categorize) &&
    form.thinking === 'default'
  ) {
    const params = { ...form }
    delete params.thinking
    return params
  }
  return (dslNormalizers[operator] || ((value?: FormRecord) => value || {}))(
    form,
  )
}

export function buildVariableAggregatorOutputsForStore(
  form: FormRecord,
  optionGroups: QueryVariableOptionGroup[],
) {
  return buildVariableAggregatorOutputs(
    normalizeVariableAggregatorGroups(form.groups),
    optionGroups,
  )
}
