import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { TagWeightFields } from '../use-tag-weights'
import { TagWeights } from './tag-weights'
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Key,
  MessageCircleQuestion,
  Save,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusDot } from '@/components/patterns/status-dot'
import { Button, Tooltip } from '@/components/ui'
import { Alert } from '@/components/ui/alert'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { isApplePlatform } from '@/lib/commands/keyboard'
import type { ChunkData } from '../types'
import { countCharacters } from '../utils'
import { ChunkEditContentField } from './chunk-edit-content-field'
import { ChunkEditImageSection } from './chunk-edit-image-section'
import { ChunkEditTagSection } from './chunk-edit-tag-section'
import { ChunkQuestionReminder } from './chunk-question-reminder'

interface ChunkEditOverlayProps {
  selectedChunk: ChunkData
  editingChunkContent: string
  onEditingChunkContentChange: (content: string) => void
  editingImportantKwd: string[]
  onEditingImportantKwdChange: (keywords: string[]) => void
  weightFields: TagWeightFields
  editingQuestionKwd: string[]
  onEditingQuestionKwdChange: (questions: string[]) => void
  editingImage: File[]
  onEditingImageChange: (files: File[]) => void
  isMarkdownPreview: boolean
  onMarkdownPreviewChange: (preview: boolean) => void
  onCancel: () => void
  onSave: () => void
  onPreviewImage: (url: string) => void
  isPending?: boolean
  canSubmit?: boolean
  /** The chunk's number in the list. */
  number?: number
  /** Unsaved changes. Without this the editor always lets you save. */
  isDirty?: boolean
  /** Another chunk is being opened. */
  isBusy?: boolean
  /** The document no longer has this chunk: what was typed can only be copied. */
  isGone?: boolean
  /** Ways on from this chunk; a missing one has nowhere to go. */
  moves?: { previous?: () => void; next?: () => void; saveNext?: () => void }
  /** Stands beside the source instead of in a sheet, which handles Escape itself. */
  docked?: boolean
}

export const ChunkEditOverlay = ({
  selectedChunk,
  editingChunkContent,
  onEditingChunkContentChange,
  editingImportantKwd,
  onEditingImportantKwdChange,
  weightFields,
  editingQuestionKwd,
  onEditingQuestionKwdChange,
  editingImage,
  onEditingImageChange,
  isMarkdownPreview,
  onMarkdownPreviewChange,
  onCancel,
  onSave,
  onPreviewImage,
  isPending = false,
  canSubmit = true,
  number,
  isDirty,
  isBusy = false,
  isGone = false,
  moves,
  docked = false,
}: ChunkEditOverlayProps) => {
  const { t } = useTranslation()
  const rootRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLTextAreaElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const movesRef = useRef<HTMLDivElement>(null)
  const saveRef = useRef<HTMLButtonElement>(null)
  const questionsRef = useRef<HTMLFieldSetElement>(null)
  const [goesOn, setGoesOn] = useState(false)
  const displayChunkId =
    selectedChunk.chunk_id.length > 16
      ? `${selectedChunk.chunk_id.slice(0, 8)}...${selectedChunk.chunk_id.slice(-8)}`
      : selectedChunk.chunk_id
  const locked = isPending || isBusy
  const canSave =
    canSubmit && isDirty !== false && !!editingChunkContent.trim() && !locked

  // Each chunk starts at its first line, ready to type. Stepping through
  // chunks with the arrows leaves the keyboard on the arrows, and a touch
  // screen keeps its keyboard away until the text is touched.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
    if (
      !movesRef.current?.contains(document.activeElement) &&
      !window.matchMedia?.('(pointer: coarse)').matches
    )
      contentRef.current?.focus({ preventScroll: true })
  }, [selectedChunk.chunk_id])

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Removing a keyword takes the focused button with it, and a click beside
    // the fields focuses nothing. The keys still belong here then, unless a
    // dialog is open over the editor.
    const target = event.target as Node
    const unclaimed =
      target === document.body &&
      !document.querySelector('dialog[open], [role="alertdialog"]')
    if (!unclaimed && !rootRef.current?.contains(target)) return
    if (event.isComposing) return
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      // A keyword still being typed is added by this very key press; save
      // through the button once it is in.
      setTimeout(() => saveRef.current?.click())
    } else if (event.key === 'Escape' && docked && !event.defaultPrevented) {
      event.preventDefault()
      onCancel()
    }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  return (
    <div
      ref={rootRef}
      className="relative flex h-full min-h-0 flex-col bg-surface"
      aria-busy={locked}
    >
      <div className="shrink-0 border-b border-line px-space-lg py-space-base">
        <div className="flex items-start justify-between gap-space-base">
          <div className="min-w-0 space-y-space-xs">
            <h2 className="text-base font-semibold text-fg">
              {t('knowledge.chunks.edit.title')}
              {number ? (
                <span className="ml-space-sm font-mono text-sm font-medium text-fg-muted">
                  #{number}
                </span>
              ) : null}
            </h2>
            <Tooltip
              content={t('knowledge.chunks.edit.fullIdTooltip', {
                id: selectedChunk.chunk_id,
              })}
            >
              <span className="inline-block max-w-full cursor-help truncate font-mono text-xs text-fg-subtle">
                {displayChunkId}
              </span>
            </Tooltip>
          </div>
          <div className="flex shrink-0 items-center gap-space-2xs">
            {moves ? (
              <div ref={movesRef} className="flex items-center">
                <Tooltip content={t('knowledge.chunks.edit.previous')} asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={moves.previous}
                    disabled={!moves.previous || locked}
                    aria-label={t('knowledge.chunks.edit.previous')}
                  >
                    <ChevronUp className="size-icon-sm" aria-hidden="true" />
                  </Button>
                </Tooltip>
                <Tooltip content={t('knowledge.chunks.edit.next')} asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={moves.next}
                    disabled={!moves.next || locked}
                    aria-label={t('knowledge.chunks.edit.next')}
                  >
                    <ChevronDown className="size-icon-sm" aria-hidden="true" />
                  </Button>
                </Tooltip>
              </div>
            ) : null}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onCancel}
              disabled={isPending}
              aria-label={t('knowledge.chunks.edit.close')}
            >
              <X className="size-icon-sm" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {isGone ? (
        <Alert
          role="alert"
          variant="warning"
          className="mx-space-lg mt-space-base flex shrink-0 flex-wrap items-center justify-between gap-space-sm text-sm"
        >
          <p className="min-w-0 flex-1 basis-60">
            {t('knowledge.chunks.edit.gone')}
          </p>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Copy className="size-icon-sm" aria-hidden="true" />}
            onClick={() =>
              void copyToClipboardWithFeedback(
                editingChunkContent,
                t('common.copied'),
                t('common.copyFailed'),
              )
            }
          >
            {t('knowledge.chunks.edit.copyText')}
          </Button>
        </Alert>
      ) : null}

      <div
        ref={bodyRef}
        className="scrollbar-thin min-h-0 flex-1 scrollbar-thumb-line-strong scrollbar-track-transparent overflow-y-auto p-space-lg"
      >
        <fieldset
          disabled={locked}
          inert={locked}
          className="min-w-0 space-y-space-lg border-0 p-0"
        >
          <ChunkEditContentField
            inputRef={contentRef}
            editingChunkContent={editingChunkContent}
            onEditingChunkContentChange={onEditingChunkContentChange}
            isMarkdownPreview={isMarkdownPreview}
            onMarkdownPreviewChange={onMarkdownPreviewChange}
          />

          {(selectedChunk.doc_type_kwd === 'image' || selectedChunk.img_id) && (
            <ChunkEditImageSection
              selectedChunk={selectedChunk}
              editingImage={editingImage}
              onEditingImageChange={onEditingImageChange}
              onPreviewImage={onPreviewImage}
            />
          )}

          <ChunkEditTagSection
            icon={<Key className="size-icon-sm text-fg-muted" />}
            label={t('knowledge.chunks.edit.keywordLabel')}
            tooltip={t('knowledge.chunks.edit.keywordTooltip')}
            value={editingImportantKwd}
            onChange={onEditingImportantKwdChange}
            placeholder={t('knowledge.chunks.edit.keywordPlaceholder')}
            variant="info"
          />

          <fieldset
            ref={questionsRef}
            aria-label={t('knowledge.chunks.edit.questionLabel')}
            tabIndex={-1}
            className="min-w-0 rounded-radius-lg border-0 p-0 outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
          >
            <ChunkEditTagSection
              icon={
                <MessageCircleQuestion className="size-icon-sm text-fg-muted" />
              }
              label={t('knowledge.chunks.edit.questionLabel')}
              tooltip={t('knowledge.chunks.edit.questionTooltip')}
              value={editingQuestionKwd}
              onChange={onEditingQuestionKwdChange}
              placeholder={t('knowledge.chunks.edit.questionPlaceholder')}
              splitCommas={false}
              variant="warning"
            />
          </fieldset>
          <TagWeights {...weightFields} />
        </fieldset>
      </div>

      <div className="shrink-0 border-t border-line bg-surface px-space-lg py-space-base">
        <ChunkQuestionReminder
          savedContent={selectedChunk.content_with_weight}
          content={editingChunkContent}
          savedQuestions={selectedChunk.question_kwd ?? []}
          questions={editingQuestionKwd}
          onQuestionsChange={onEditingQuestionKwdChange}
          onShowQuestions={() => {
            questionsRef.current?.scrollIntoView({ block: 'center' })
            questionsRef.current?.focus({ preventScroll: true })
          }}
        />
        <div className="flex flex-wrap items-center justify-end gap-space-sm">
          <div className="flex min-w-0 flex-1 basis-40 items-center gap-space-base text-xs text-fg-subtle">
            <span className="whitespace-nowrap tabular-nums">
              {t('knowledge.chunks.list.characters', {
                count: countCharacters(editingChunkContent),
              })}
            </span>
            <output aria-live="polite" className="flex">
              {isDirty ? (
                <StatusDot
                  tone="warning"
                  label={t('knowledge.common.unsaved.label')}
                />
              ) : null}
            </output>
          </div>
          <div className="flex gap-space-sm">
            <Button variant="outline" onClick={onCancel} disabled={isPending}>
              {t('knowledge.chunks.edit.cancel')}
            </Button>
            {moves ? (
              <Button
                variant="outline"
                onClick={() => {
                  setGoesOn(true)
                  moves.saveNext?.()
                }}
                disabled={!canSave || !moves.saveNext}
                loading={isPending && goesOn}
              >
                {t('knowledge.chunks.edit.saveNext')}
              </Button>
            ) : null}
            <Tooltip
              content={t('knowledge.chunks.edit.save')}
              shortcut={[isApplePlatform() ? '⌘' : 'Ctrl', 'Enter']}
              asChild
            >
              <Button
                ref={saveRef}
                aria-keyshortcuts="Control+Enter Meta+Enter"
                onClick={() => {
                  if (!canSave) return
                  setGoesOn(false)
                  onSave()
                }}
                disabled={!canSave}
                loading={isPending && !goesOn}
                leftIcon={<Save className="size-icon-sm" />}
              >
                {t('knowledge.chunks.edit.save')}
              </Button>
            </Tooltip>
          </div>
        </div>
      </div>
    </div>
  )
}
