import { normalizeRaptorConfig } from '@/lib/knowledge/raptor-config'
import { sameContent } from '@/lib/rebase-edits'
import type { KnowledgeBase, UpdateKBRequest } from '@/types/api'
import {
  knowledgeSettingsFormValuesSchema,
  getDefaultFormValues,
  type KnowledgeSettingsFormData,
  type KnowledgeSettingsFormInput,
} from '@/types/knowledge-form'

export type KnowledgeBaseWithPipeline = KnowledgeBase & {
  pipeline_id?: string | null
}

const normalizeChunkTokenNum = (value: unknown, fallback: number): number => {
  if (value === null || value === undefined || value === '') return fallback

  const numericValue = Number(value)

  return Number.isFinite(numericValue) ? Math.max(numericValue, 1) : fallback
}

/**
 * 将知识库详情映射为设置表单的初始值。纯函数，从 KnowledgeSettingsPage 抽出以控制文件体积。
 */
export const buildKnowledgeSettingsFormValues = (
  currentKnowledgeBase: KnowledgeBaseWithPipeline,
  normalizeEmbdId: (value: string) => string,
): KnowledgeSettingsFormData => {
  const defaultValues = getDefaultFormValues()
  const config = currentKnowledgeBase.parser_config
  const parentChild = config?.parent_child
  const rawValues = {
    name: currentKnowledgeBase.name || '',
    description: currentKnowledgeBase.description || '',
    permission: (currentKnowledgeBase.permission as 'me' | 'team') || 'me',
    avatar: currentKnowledgeBase.avatar || '',
    parseType: currentKnowledgeBase.pipeline_id ? 2 : 1,
    parser_id: currentKnowledgeBase.parser_id || 'naive',
    pipeline_id: currentKnowledgeBase.pipeline_id || '',
    embd_id: normalizeEmbdId(currentKnowledgeBase.embd_id || ''),
    pagerank: currentKnowledgeBase.pagerank || 0,
    parser_config: {
      ...defaultValues.parser_config,
      ...currentKnowledgeBase.parser_config,
      raptor: normalizeRaptorConfig(
        config?.raptor ?? defaultValues.parser_config?.raptor,
      ),
      // REST stores a nested parent_child object; the existing controls edit leaves.
      ...(parentChild && typeof parentChild === 'object'
        ? {
            enable_children: parentChild.use_parent_child ?? false,
            children_delimiter: parentChild.children_delimiter ?? '\n',
          }
        : {}),
      chunk_token_num: normalizeChunkTokenNum(
        currentKnowledgeBase.parser_config?.chunk_token_num,
        defaultValues.parser_config?.chunk_token_num ?? 512,
      ),
      // 回退兼容：优先使用 image_table_context_window，否则回退到 image_context_size 或 table_context_size
      image_table_context_window:
        currentKnowledgeBase.parser_config?.image_table_context_window ??
        currentKnowledgeBase.parser_config?.image_context_size ??
        currentKnowledgeBase.parser_config?.table_context_size ??
        0,
    },
  }

  return knowledgeSettingsFormValuesSchema.parse(rawValues)
}

/** Keep persisted and execution parent-child fields consistent, including disablement. */
export function buildKnowledgeSettingsParserConfig(
  config: NonNullable<KnowledgeSettingsFormData['parser_config']>,
): Record<string, unknown> {
  return {
    ...config,
    raptor: normalizeRaptorConfig(config.raptor),
    parent_child: {
      use_parent_child: config.enable_children,
      children_delimiter: config.children_delimiter,
    },
    image_context_size: config.image_table_context_window,
    table_context_size: config.image_table_context_window,
  }
}

/**
 * What applies to the knowledge base whichever way it is parsed. A pipeline
 * brings its own chunking, so that is left out and stays as it is stored.
 */
const sharedParserConfig = ({
  graphrag,
  raptor,
  llm_id,
  tag_kb_ids,
}: NonNullable<KnowledgeSettingsFormData['parser_config']>) => ({
  graphrag,
  raptor: normalizeRaptorConfig(raptor),
  llm_id,
  // The service takes a list or nothing.
  tag_kb_ids: tag_kb_ids ?? undefined,
})

/** The one request a save sends; the other parsing mode is cleared or left out. */
export function buildKnowledgeSettingsUpdate(
  id: string,
  data: KnowledgeSettingsFormData,
): UpdateKBRequest {
  const builtin = data.parseType === 1
  return {
    kb_id: id,
    name: data.name.trim(),
    // Null is left out of the request, which would keep the old text.
    description: data.description?.trim() ?? '',
    permission: data.permission || null,
    avatar: data.avatar || null,
    parser_id: builtin ? data.parser_id : null,
    embd_id: data.embd_id?.trim() || null,
    pagerank: data.pagerank || 0,
    parser_config: data.parser_config
      ? (builtin ? buildKnowledgeSettingsParserConfig : sharedParserConfig)(
          data.parser_config,
        )
      : null,
    pipeline_id: builtin ? '' : data.pipeline_id,
  }
}

/** Number inputs hold text while they are edited; compare what it stands for. */
const parsed = (values: KnowledgeSettingsFormInput) =>
  knowledgeSettingsFormValuesSchema.safeParse(values).data ??
  (values as KnowledgeSettingsFormData)

/** Whether saving `values` would change anything about `saved`. */
export const hasSettingsChanges = (
  values: KnowledgeSettingsFormInput,
  saved: KnowledgeSettingsFormData,
) =>
  !sameContent(
    buildKnowledgeSettingsUpdate('', parsed(values)),
    buildKnowledgeSettingsUpdate('', parsed(saved)),
  )

/**
 * How new documents are cut up. The graph, the summary index and the tag sets
 * belong to the base: every document gets them the next time it is parsed.
 */
const chunkingOf = (values: KnowledgeSettingsFormData) => {
  const { parser_id, pipeline_id, parser_config } =
    buildKnowledgeSettingsUpdate('', parsed(values))
  const {
    graphrag: _graphrag,
    raptor: _raptor,
    llm_id: _model,
    tag_kb_ids: _tagSets,
    ...config
  } = (parser_config ?? {}) as Record<string, unknown>
  return { parser_id, pipeline_id, config }
}

export const hasChunkingChanges = (
  values: KnowledgeSettingsFormData,
  saved: KnowledgeSettingsFormData,
) => !sameContent(chunkingOf(values), chunkingOf(saved))
