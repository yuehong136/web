/**
 * 引用展示共享辅助：文档类型图标与标签、纯文本摘要、ID 截断和原文链接。
 * 引用芯片、来源条与 ReferenceDetailPanel 共用。纯函数/纯展示，无业务状态。
 */
import { FileText, FileType, Image, Table2 } from 'lucide-react'
import { CHUNK_CONTENT_PURIFY } from '@/components/knowledge/chunk-content'
import { cn } from '@/lib/utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'

/** The shared chunk policy (components/knowledge/chunk-content). */
export const CHUNK_CONTENT_PURIFY_OPTIONS = CHUNK_CONTENT_PURIFY

/**
 * 文档类型图标。仅作装饰：文档名和类型标签另以文字给出。
 */
export function getDocTypeIcon(
  docType?: string,
  docName?: string,
  className = 'size-icon-md',
) {
  const iconClass = (color: string) => cn('shrink-0', color, className)

  if (docType === 'table') {
    return <Table2 aria-hidden className={iconClass('text-accent-fg')} />
  }
  if (docType === 'image') {
    return <Image aria-hidden className={iconClass('text-success-fg')} />
  }

  switch (docName?.split('.').pop()?.toLowerCase()) {
    case 'pdf':
      return <FileText aria-hidden className={iconClass('text-danger-fg')} />
    case 'doc':
    case 'docx':
      return <FileText aria-hidden className={iconClass('text-accent-fg')} />
    case 'xls':
    case 'xlsx':
      return <Table2 aria-hidden className={iconClass('text-success-fg')} />
    case 'md':
    case 'mdx':
      return <FileType aria-hidden className={iconClass('text-fg-muted')} />
  }

  return <FileText aria-hidden className={iconClass('text-fg-subtle')} />
}

/**
 * 文档类型标签的 i18n key
 */
export function getDocTypeLabelKey(docType?: string): string {
  switch (docType) {
    case 'table':
      return 'reference.docType.table'
    case 'image':
      return 'reference.docType.image'
    default:
      return 'reference.docType.text'
  }
}

/**
 * 去掉 HTML 标签并合并空白，得到按纯文本展示或复制的内容
 */
export function toPlainText(content?: string | null): string {
  if (!content) return ''
  return content
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * 截取摘要
 */
export function truncateText(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength)}...`
}

/**
 * 截断 ID 显示
 */
export function truncateId(id: string, maxLength = 12): string {
  if (!id || id.length <= maxLength) return id
  return id.slice(0, maxLength) + '...'
}

export type OriginalSource =
  | {
      kind: 'document'
      documentId: string
      documentName?: string
      /** The cited chunk, for the preview to open at its passage. */
      passage?: { chunkId: string; datasetId: string }
    }
  | { kind: 'web'; url: string }

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value !== ''

/** 只放行 http(s) 链接；url 来自检索结果，按不可信输入对待 */
function toWebUrl(value: unknown): string | null {
  if (!isNonEmptyString(value)) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : null
  } catch {
    return null
  }
}

/**
 * 引用的原文入口。知识库切片打开文档预览，并定位到引用的片段；
 * 联网检索结果没有知识库文档（知识库 ID 为空、文档 ID 是临时值），打开它的
 * 来源网页；两者都没有时返回 null，不提供原文入口。
 */
export function getOriginalSource(
  chunk: Pick<
    ReferenceChunk,
    'id' | 'dataset_id' | 'document_id' | 'document_name' | 'url'
  >,
): OriginalSource | null {
  if (
    isNonEmptyString(chunk.dataset_id) &&
    isNonEmptyString(chunk.document_id)
  ) {
    return {
      kind: 'document',
      documentId: chunk.document_id,
      documentName: chunk.document_name || undefined,
      passage: isNonEmptyString(chunk.id)
        ? { chunkId: chunk.id, datasetId: chunk.dataset_id }
        : undefined,
    }
  }
  const url = toWebUrl(chunk.url)
  return url ? { kind: 'web', url } : null
}

export interface OriginalSourceLink {
  href: string
  /** 链接文字的 i18n key */
  labelKey: string
  /** 说明（新标签页打开什么）的 i18n key */
  hintKey: string
}

/**
 * 原文链接：调用方渲染成 `target="_blank" rel="noopener noreferrer"` 的
 * `<a>`，外部网页不带 opener 与 referrer。
 */
export function getOriginalSourceLink(
  source: OriginalSource,
): OriginalSourceLink {
  if (source.kind === 'web') {
    return {
      href: source.url,
      labelKey: 'reference.openWebSource',
      hintKey: 'reference.openWebSourceHint',
    }
  }
  const params = new URLSearchParams()
  if (source.documentName) params.set('name', source.documentName)
  // Only ids: the passage itself never enters an address.
  if (source.passage) {
    params.set('chunk', source.passage.chunkId)
    params.set('dataset', source.passage.datasetId)
  }
  const query = params.toString()
  return {
    href: `/document/${encodeURIComponent(source.documentId)}/preview${query ? `?${query}` : ''}`,
    labelKey: 'sources.viewDocument',
    hintKey: 'sources.viewDocumentLabel',
  }
}
