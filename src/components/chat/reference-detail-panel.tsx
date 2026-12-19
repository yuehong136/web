import {
  lazy,
  Suspense,
  useContext,
  useCallback,
  useMemo,
  useState,
} from 'react'
import {
  DocumentImageAccess,
  SharedRunImages,
} from '@/hooks/use-document-image'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { Watermark } from '@/components/ui/watermark'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ContextPanel } from '@/components/patterns/context-panel'
import { SafeHtml } from '@/components/ui/safe-html'
import { ReferenceDiagnostics } from '@/components/chat/reference-diagnostics'
import { ReferenceMetadataBadges } from '@/components/chat/reference-metadata-badges'
import {
  CHUNK_CONTENT_PURIFY_OPTIONS,
  getDocTypeIcon,
  getOriginalSource,
  getOriginalSourceLink,
  toPlainText,
} from '@/components/chat/reference-meta'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { copyToClipboard } from '@/lib/utils'
import { toast } from '@/lib/toast'
import { useAuthStore } from '@/stores'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { HighlightText } from '@/components/knowledge/HighlightText'
import { markedChunkHtml } from '@/components/chat/reference-highlight'
import '@/styles/typography.css'

const SharedReferencePreview = lazy(() =>
  import('./shared-reference-preview').then((m) => ({
    default: m.SharedReferencePreview,
  })),
)

export interface ReferenceDetailPanelProps {
  onClose: () => void
  onSelectChunk?: (chunk: ReferenceChunk) => void
  chunk: ReferenceChunk | null
  allChunks?: ReferenceChunk[]
  onCopySuccess?: () => void
}

const hasEntries = (value?: Record<string, unknown> | null) =>
  Boolean(value && Object.keys(value).length)

/**
 * Source content shares one scrolling panel across desktop and mobile sheets.
 * 检索匹配评分只在技术详情的检索诊断区展示，标题区和同文档引用都不展示评分。
 */
export function ReferenceDetailPanel({
  onClose,
  onSelectChunk,
  chunk,
  allChunks,
  onCopySuccess,
}: ReferenceDetailPanelProps) {
  const { t, i18n } = useTranslation()
  const [copiedContent, setCopiedContent] = useState<string | null>(null)
  const accountAccess = useContext(DocumentImageAccess)
  const shared = useContext(SharedRunImages)
  const user = useAuthStore((state) =>
    accountAccess === false ? null : state.user,
  )
  const { t: tw } = useTypedTranslation('chat.aiWorkspace')
  const locale = i18n.resolvedLanguage ?? i18n.language
  const watermarkContent = useMemo(
    () => [
      user?.email || user?.nickname || '',
      new Intl.DateTimeFormat(locale).format(new Date()),
    ],
    [user?.email, user?.nickname, locale],
  )
  const relatedChunks = useMemo(
    () =>
      // 没有文档 ID（如知识图谱汇总）时不能把其他无文档片段当成同文档引用
      chunk?.document_id
        ? (allChunks
            ?.filter(
              (item) =>
                item.dataset_id === chunk.dataset_id &&
                item.document_id === chunk.document_id &&
                item.id !== chunk.id,
            )
            .slice(0, 3) ?? [])
        : [],
    [allChunks, chunk],
  )
  const content = chunk?.content ?? ''
  // Matched words, when the search engine reported them.
  const marked = markedChunkHtml(chunk)
  const plainContent = toPlainText(content)
  const copy = useCallback(async () => {
    if (!plainContent) return
    try {
      await copyToClipboard(plainContent)
      setCopiedContent(content)
      toast.success(t('sources.copied'))
      onCopySuccess?.()
    } catch {
      toast.error(t('sources.copyFailed'))
    }
  }, [content, plainContent, onCopySuccess, t])
  if (!chunk) return null
  const documentName = chunk.document_name || t('sources.unknownDocument')
  // 知识库切片打开文档预览，联网结果打开来源网页；都没有时说明没有原文
  const originalSource = getOriginalSource(chunk)
  const originalLink =
    originalSource &&
    (originalSource.kind === 'web' || accountAccess !== false) &&
    getOriginalSourceLink(originalSource)
  const sharedDocument =
    shared && originalSource?.kind === 'document' ? originalSource : null
  return (
    <ContextPanel
      width="full"
      title={
        <span className="flex min-w-0 items-center gap-space-sm">
          {getDocTypeIcon(chunk.doc_type, chunk.document_name, 'size-icon-md')}
          <span className="truncate">{documentName}</span>
        </span>
      }
      description={t('sources.description')}
      onClose={onClose}
      closeLabel={t('common.close')}
      actions={
        originalLink && (
          <Button asChild variant="outline" size="sm">
            <a
              href={originalLink.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t(originalLink.hintKey)}
              title={t(originalLink.hintKey)}
            >
              <ExternalLink aria-hidden className="size-icon-sm" />
              {t(originalLink.labelKey)}
            </a>
          </Button>
        )
      }
    >
      <div className="space-y-space-lg">
        {sharedDocument && shared && (
          <Suspense fallback={<output>{t('common.loading')}</output>}>
            <SharedReferencePreview
              key={sharedDocument.documentId}
              source={sharedDocument}
              shared={shared}
              imageId={chunk.image_id}
            />
          </Suspense>
        )}
        {!originalLink && !sharedDocument && (
          <p className="text-sm text-fg-muted">{tw('noOriginal')}</p>
        )}
        <section className="space-y-space-base">
          <div className="flex flex-wrap items-center justify-between gap-space-sm">
            <h3 className="text-sm font-semibold">{t('sources.content')}</h3>
            <Button
              size="sm"
              variant="ghost"
              disabled={!plainContent}
              onClick={() => void copy()}
            >
              {copiedContent === content ? (
                <Check aria-hidden className="size-icon-sm" />
              ) : (
                <Copy aria-hidden className="size-icon-sm" />
              )}
              {copiedContent === content
                ? t('sources.copied')
                : t('sources.copy')}
            </Button>
          </div>
          <Watermark content={watermarkContent} fontSize={12} gap={[80, 80]}>
            <div className="rounded-radius-lg border border-line-subtle bg-sunken p-space-base">
              {content.includes('<') ? (
                <SafeHtml
                  className="prose prose-sm max-w-none break-words text-fg"
                  html={content}
                  options={CHUNK_CONTENT_PURIFY_OPTIONS}
                />
              ) : marked ? (
                <HighlightText
                  html={marked}
                  className="text-sm leading-relaxed break-words text-fg"
                />
              ) : (
                <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-fg">
                  {content || t('sources.noContent')}
                </p>
              )}
            </div>
          </Watermark>
        </section>
        {/* 文档元数据（应用配置的字段，按纯文本展示）；没有时不留空标题 */}
        {hasEntries(chunk.document_metadata) && (
          <section>
            <h3 className="text-sm font-semibold">
              {t('reference.documentMetadata')}
            </h3>
            <ReferenceMetadataBadges metadata={chunk.document_metadata} />
          </section>
        )}
        <details className="space-y-space-base rounded-radius-lg border border-line-subtle p-space-base">
          <summary className="cursor-pointer text-sm font-medium">
            {tw('technicalDetails')}
          </summary>
          <ReferenceDiagnostics chunk={chunk} onCopySuccess={onCopySuccess} />
        </details>
        {relatedChunks.length > 0 && (
          <section className="space-y-space-base">
            <h3 className="text-sm font-semibold">
              {t('sources.relatedPassages', {
                count: relatedChunks.length,
              })}
            </h3>
            {relatedChunks.map((item) =>
              onSelectChunk ? (
                <Button
                  key={item.id}
                  variant="outline"
                  className="h-auto w-full justify-start text-left whitespace-normal"
                  onClick={() => onSelectChunk(item)}
                >
                  <span className="line-clamp-3">
                    {toPlainText(item.content)}
                  </span>
                </Button>
              ) : (
                <p
                  key={item.id}
                  className="line-clamp-3 rounded-radius-md border border-line-subtle bg-surface p-space-base text-sm leading-relaxed text-fg-muted"
                >
                  {toPlainText(item.content)}
                </p>
              ),
            )}
          </section>
        )}
      </div>
    </ContextPanel>
  )
}
