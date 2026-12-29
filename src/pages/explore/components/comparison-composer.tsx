import { DepthPreference } from '@/lib/chat/retrieval-depth'
import { useContext, useEffect, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Columns2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { type RetrievalDepth } from '@/api/conversation'
import { useChatUpload } from '@/hooks/use-chat-upload'
import { uploadConfig } from '@/config/chat'
import { toast } from '@/lib/toast'
import { ExploreComposer } from '@/pages/explore/components/explore-composer'
import { ExploreDropOverlay } from '@/pages/explore/components/explore-drop-overlay'
import { useExploreDrop } from '@/pages/explore/hooks/use-explore-drop'
import type { ModelComparison } from '@/pages/explore/hooks/use-model-comparison'

interface Props {
  inputRef: RefObject<ChatComposerRef | null>
  comparison: ModelComparison
  canSearch: boolean
  defaultDepth?: RetrievalDepth
  internetAvailable: boolean
  onDraftChange: (dirty: boolean) => void
}

export function ComparisonComposer({
  inputRef,
  comparison,
  canSearch,
  defaultDepth,
  internetAvailable,
  onDraftChange,
}: Props) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [choice, setDepth] = useState<RetrievalDepth | null>()
  const preference = useContext(DepthPreference)
  const selected = choice === undefined ? preference?.value : choice
  const depth = selected === undefined ? defaultDepth : (selected ?? undefined)
  const [internet, setInternet] = useState(false)
  const [tray, setTray] = useState(false)
  const uploads = useChatUpload()
  const files = uploads.getUploadedFiles()
  const { focus, columns } = comparison
  const focused = focus === undefined ? undefined : columns[focus].model
  const target =
    focused ?? (columns.length === 1 ? columns[0].model : undefined)
  const dirty = !!(text || uploads.files.length)
  useEffect(() => onDraftChange(dirty), [dirty, onDraftChange])
  const add = (file: File) => {
    if (file.size > uploadConfig.maxSize) {
      toast.error(t('explore.toast.fileTooLarge', { name: file.name }))
      return
    }
    if (uploads.getFileCount() >= uploadConfig.maxCount) {
      toast.error(
        t('explore.dragUpload.limits', {
          count: uploadConfig.maxCount,
          size: Math.round(uploadConfig.maxSize / 1024 / 1024),
        }),
      )
      return
    }
    void uploads.upload(file)
  }
  const { containerRef, isDragging } = useExploreDrop(
    () => setTray(true),
    (list) => Array.from(list).forEach(add),
  )
  const canSubmit =
    comparison.canSend &&
    !uploads.uploading &&
    !uploads.hasError &&
    !!(text.trim() || files.length)
  const submit = (value: string) => {
    if (
      !canSubmit ||
      !comparison.send({
        text: value.trim() || t('explore.attachmentOnlyPrompt'),
        files,
        reasoning: canSearch ? depth : undefined,
        internet: internet && internetAvailable,
      })
    )
      return
    setText('')
    setDepth(undefined)
    uploads.clearFiles()
  }
  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-3xl">
      {isDragging && <ExploreDropOverlay />}
      {focused && (
        <div className="mb-space-xs flex items-center justify-between gap-space-xs">
          <output className="truncate text-sm font-medium text-accent-fg">
            {t('explore.comparison.focused', { model: focused.label })}
          </output>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => comparison.setFocus()}
          >
            <Columns2 aria-hidden />
            {t('explore.comparison.compareAll')}
          </Button>
        </div>
      )}
      <ExploreComposer
        inputRef={inputRef}
        placement={comparison.turns.length ? 'thread' : 'empty'}
        value={text}
        onChange={setText}
        onSubmit={submit}
        placeholder={
          target
            ? t('explore.comparison.continuePrompt', { model: target.label })
            : t('explore.comparison.comparePrompt')
        }
        isStreaming={comparison.running}
        stopLabel={
          target ? t('explore.sender.stop') : t('explore.comparison.stopAll')
        }
        onStop={comparison.stopAll}
        canSubmit={canSubmit}
        disabled={false}
        uploads={{
          files: uploads.files,
          uploading: uploads.uploading,
          readyCount: files.length,
          hasError: uploads.hasError,
          add,
          remove: uploads.removeFile,
          retry: (uid) => void uploads.retry(uid),
        }}
        attachmentsOpen={tray}
        onAttachmentsOpenChange={setTray}
        dragging={isDragging}
        retrievalDepth={canSearch ? depth : undefined}
        onRetrievalDepthChange={
          canSearch ? (value) => setDepth(value ?? null) : undefined
        }
        internet={internet}
        onInternetChange={setInternet}
        internetAvailable={internetAvailable}
      />
    </div>
  )
}
