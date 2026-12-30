import {
  useCallback,
  useContext,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react'
import { Globe, Paperclip } from 'lucide-react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import {
  ChatComposer,
  type ChatComposerRef,
} from '@/components/chat/chat-composer'
import type { RetrievalDepth, ThinkingMode } from '@/api/conversation'
import { ThinkingSelect } from '@/components/chat/thinking-select'
import { RetrievalDepthSelect } from '@/components/chat/retrieval-depth-select'
import { ComposerQuote } from '@/components/chat/composer-quote'
import { DocumentScopeChips } from '@/components/chat/document-scope-chips'
import { DocumentScopePicker } from '@/components/chat/document-scope-picker'
import { useAtTrigger } from '@/components/chat/use-at-trigger'
import { useComposerShortcut } from '@/components/chat/use-composer-shortcut'
import { useModelIdentity } from '@/components/models/model-identity'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { PromptInputButton } from '@/components/patterns/chat/prompt-input'
import { PromptInputAttachments } from '@/components/patterns/chat/prompt-input-attachments'
import { UploadFailedHint } from '@/components/patterns/chat/upload-failed-hint'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip } from '@/components/ui/tooltip'
import { uploadConfig, type UploadFile } from '@/config/chat'
import { DocumentScopeContext } from '@/lib/chat/document-scope'
import { formatBytes } from '@/lib/utils'
import {
  useExploreDraftText,
  type ExploreDraft,
} from '../hooks/use-explore-draft'
// Same hero composer as Home: larger radius, tide glow only while focused.
import '@/components/patterns/chat/tide-composer.css'

const getAttachmentStatusLabel = (file: UploadFile, t: TFunction) => {
  if (file.status === 'uploading')
    return t('explore.attachmentStatus.uploading', {
      percent: Math.round(file.percent || 0),
    })
  if (file.status === 'error') return t('explore.attachmentStatus.error')
  if (file.response)
    return t('explore.attachmentStatus.ready', {
      type: file.response.extension?.toUpperCase() || 'FILE',
      size: formatBytes(file.response.size || file.size || 0),
    })
  return formatBytes(file.size || 0)
}

/** The app's own model as a pill caption: provider logo, name, "app default". */
export function ExploreAppModel({ reference }: { reference: string }) {
  const { t } = useTranslation()
  const identity = useModelIdentity({ reference })
  return (
    <span
      data-model-identity
      className="inline-flex min-w-0 items-center gap-space-xs"
    >
      {identity.provider ? (
        <ProviderLogo provider={identity.provider} size="sm" />
      ) : null}
      <span className="min-w-0 truncate text-fg">
        {identity.label ?? t('common.modelPicker.savedModel')}
      </span>
      <span className="shrink-0">· {t('explore.sender.appModel')}</span>
    </span>
  )
}

export interface ExploreComposerProps {
  inputRef?: RefObject<ChatComposerRef | null>
  /** Below a thread, or in the middle of a new conversation. */
  placement: 'thread' | 'empty'
  value: string
  onChange: (value: string) => void
  /** The passage of an answer the question is about. */
  quote?: string
  onQuoteRemove?: () => void
  onSubmit: (message: string) => void
  onStop: () => void
  /** Takes the message while an answer runs, to be sent after it. */
  onQueue?: (message: string) => void
  placeholder?: string
  stopLabel?: string
  isStreaming: boolean
  disabled: boolean
  canSubmit: boolean
  filesNeedApp?: boolean
  uploads: {
    files: UploadFile[]
    uploading: boolean
    readyCount: number
    hasError: boolean
    /** Checks the size, uploads and reports the result. */
    add: (file: File) => void
    remove: (uid: string) => void
    retry: (uid: string) => void
  }
  attachmentsOpen: boolean
  onAttachmentsOpenChange: (open: boolean) => void
  /** Files are being dragged over the page. */
  dragging: boolean
  thinkingMode?: ThinkingMode
  retrievalDepth?: RetrievalDepth
  onThinkingChange?: (mode?: ThinkingMode) => void
  onRetrievalDepthChange?: (depth?: RetrievalDepth) => void
  internet: boolean
  onInternetChange: (enabled: boolean) => void
  /** The app has a Tavily key; without one web search stays off. */
  internetAvailable: boolean
  /** The app's model; Explore conversations cannot switch it per turn. */
  model?: ReactNode
}

/**
 * The composer on the page's draft. It alone follows the text, so typing
 * renders neither the page nor its thread; the page says whether a turn may
 * go at all, and this adds that there is something to send.
 */
export function ExploreDraftComposer({
  draft,
  canSend,
  ...composer
}: Omit<ExploreComposerProps, 'value' | 'onChange' | 'canSubmit'> & {
  draft: ExploreDraft
  /** No run, history load, running or failed upload is in the way. */
  canSend: boolean
}) {
  const value = useExploreDraftText(draft)
  const change = useCallback(
    (text: string) => draft.setState(text, true),
    [draft],
  )
  return (
    <ExploreComposer
      {...composer}
      value={value}
      onChange={change}
      canSubmit={
        canSend && (value.trim().length > 0 || composer.uploads.readyCount > 0)
      }
    />
  )
}

/** The shared composer with attachments, research toggles, the app model and send. */
export function ExploreComposer({
  inputRef,
  placement,
  value,
  onChange,
  quote = '',
  onQuoteRemove,
  onSubmit,
  onStop,
  onQueue,
  placeholder,
  stopLabel,
  isStreaming,
  disabled,
  canSubmit,
  filesNeedApp,
  uploads,
  attachmentsOpen,
  onAttachmentsOpenChange,
  dragging,
  retrievalDepth,
  thinkingMode,
  onThinkingChange,
  onRetrievalDepthChange,
  internet,
  onInternetChange,
  internetAvailable,
  model,
}: ExploreComposerProps) {
  const { t } = useTranslation()
  const ownInput = useRef<ChatComposerRef>(null)
  const composer = inputRef ?? ownInput
  useComposerShortcut(composer)
  // Null in a comparison and for an app that searches nothing.
  const documents = useContext(DocumentScopeContext)
  const at = useAtTrigger(composer, disabled || !documents)
  const change = (next: string) => {
    at.handleInputChange(
      next,
      value,
      composer.current?.inputElement?.selectionStart ?? next.length,
    )
    onChange(next)
  }
  // The queue holds text: files would have to be chosen anew.
  const queueBlocked = uploads.files.length ? t('chat.queue.files') : undefined
  return (
    <ChatComposer
      resizable
      ref={composer}
      className="tide-composer @container"
      value={value}
      onChange={change}
      placeholder={
        placeholder ??
        t(
          quote
            ? 'chat.quote.placeholder'
            : isStreaming && onQueue && !queueBlocked
              ? 'chat.queue.placeholder'
              : documents
                ? placement === 'empty'
                  ? 'chat.scope.placeholder'
                  : 'chat.scope.followUp'
                : 'explore.sender.placeholder',
        )
      }
      disabled={disabled}
      // The page decides when a turn can go: text, or attachments alone.
      allowEmpty={canSubmit}
      state={
        isStreaming
          ? { kind: 'running', stop: onStop }
          : canSubmit
            ? { kind: 'ready' }
            : { kind: 'blocked' }
      }
      onSubmit={(message) => {
        onSubmit(message)
        onAttachmentsOpenChange(false)
      }}
      onQueue={onQueue}
      queueBlocked={queueBlocked}
      onPasteFile={(files) => {
        onAttachmentsOpenChange(true)
        for (const file of Array.from(files)) uploads.add(file)
      }}
      autoSize={{ minRows: 2, maxRows: 8 }}
      labels={{
        stop: stopLabel ?? t('explore.sender.stop'),
      }}
      slots={{
        hint:
          uploads.hasError && !uploads.uploading ? (
            <UploadFailedHint
              trayOpen={attachmentsOpen}
              onOpenTray={() => onAttachmentsOpenChange(true)}
            >
              {t('explore.sender.uploadErrorHint')}
            </UploadFailedHint>
          ) : documents?.docIds.length ? (
            t('chat.scope.hint', { count: documents.docIds.length })
          ) : placement === 'empty' ? (
            false
          ) : undefined,
        quote: onQuoteRemove && (
          <ComposerQuote quote={quote} onRemove={onQuoteRemove} />
        ),
        context: documents?.docIds.length ? (
          <DocumentScopeChips scope={documents} disabled={disabled} />
        ) : undefined,
        attachments: attachmentsOpen ? (
          <PromptInputAttachments
            files={uploads.files}
            focusFailedOnOpen={uploads.hasError && !dragging}
            describe={(file) => getAttachmentStatusLabel(file, t)}
            labels={{
              title: t('explore.sender.uploadFile'),
              close: t('common.close'),
              pick: t('explore.dragUpload.action'),
              release: t('explore.dragUpload.titleShort'),
              limits: t('explore.dragUpload.limits', {
                count: uploadConfig.maxCount,
                size: Math.round(uploadConfig.maxSize / 1024 / 1024),
              }),
              remove: (name) => t('explore.attachmentStatus.remove', { name }),
              retry: (name) => t('explore.attachmentStatus.retry', { name }),
            }}
            maxCount={uploadConfig.maxCount}
            dragging={dragging}
            onUpload={uploads.add}
            onRemove={uploads.remove}
            onRetry={uploads.retry}
            onClose={() => onAttachmentsOpenChange(false)}
          />
        ) : undefined,
        leading: (
          <>
            <PromptInputButton
              iconOnly
              className={uploads.readyCount > 0 ? 'px-space-sm' : undefined}
              pressed={attachmentsOpen}
              onClick={() => onAttachmentsOpenChange(!attachmentsOpen)}
              aria-label={t('explore.sender.uploadFile')}
              title={t('explore.sender.uploadFile')}
            >
              <Paperclip aria-hidden="true" />
              {uploads.readyCount > 0 && (
                <span className="font-mono">{uploads.readyCount}</span>
              )}
            </PromptInputButton>
            {documents && (
              <DocumentScopePicker
                scope={documents}
                trigger={at}
                disabled={disabled}
                side={placement === 'empty' ? 'bottom' : 'top'}
                onChosen={() => {
                  const next = at.removeAtSymbol(value)
                  if (next !== value) onChange(next)
                }}
              />
            )}
            {onThinkingChange && (
              <ThinkingSelect
                value={thinkingMode}
                onChange={onThinkingChange}
                disabled={disabled}
              />
            )}
            {onRetrievalDepthChange && (
              <RetrievalDepthSelect
                value={retrievalDepth}
                onChange={onRetrievalDepthChange}
                disabled={disabled}
              />
            )}
            <Tooltip
              content={t('explore.sender.onlineSearchUnavailable')}
              disabled={internetAvailable}
            >
              <PromptInputButton
                aria-label={t('explore.sender.onlineSearch')}
                title={
                  internetAvailable
                    ? t('explore.sender.onlineSearch')
                    : undefined
                }
                className="px-space-xs @xs:px-space-sm"
                pressed={internet && internetAvailable}
                disabled={!internetAvailable}
                onClick={() => onInternetChange(!internet)}
              >
                <Globe aria-hidden="true" />
                <span className="hidden @xs:inline">
                  {t('explore.sender.onlineSearch')}
                </span>
              </PromptInputButton>
            </Tooltip>
          </>
        ),
        configuration: (
          <span
            className="flex min-w-0 items-center gap-space-sm text-xs text-fg-subtle"
            aria-live="polite"
          >
            {uploads.uploading ? (
              <span className="flex items-center gap-space-xs">
                <Spinner size="sm" />
                {t('explore.sender.uploading')}
              </span>
            ) : filesNeedApp ? (
              <span>{t('explore.sidebar.selectAppFirst')}</span>
            ) : uploads.readyCount > 0 && !uploads.hasError ? (
              <span className="truncate">
                {t('explore.sender.attachmentsReady', {
                  count: uploads.readyCount,
                })}
                {!value.trim() && ` · ${t('explore.sender.canSendDirectly')}`}
              </span>
            ) : null}
            {model && (
              <span className="hidden min-w-0 items-center gap-space-xs truncate @md:inline-flex">
                {model}
              </span>
            )}
          </span>
        ),
      }}
    />
  )
}
