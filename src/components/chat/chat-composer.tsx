import {
  forwardRef,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ListPlus, Mic, Square, X } from 'lucide-react'
import { useChatTranscription } from '@/hooks/use-chat-transcription'
import { Button } from '@/components/ui/button'
import { ComposerResizeHandle } from './composer-resize-handle'
import { ComposerSendButton } from './composer-send-button'
import { OPEN_LAYER } from './open-layer'
import {
  PromptInput,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputTextarea,
  PromptInputTools,
  type PromptInputTextareaHandle,
} from '@/components/patterns/chat/prompt-input'
import { cn } from '@/lib/utils'
import '@/components/chat/chat-composer.css'

export type ComposerState =
  | { kind: 'ready' }
  | { kind: 'blocked'; reason?: string }
  | { kind: 'running'; stop: () => void }

/** Focus and the native textarea (e.g. for the caret position). */
export type ChatComposerRef = PromptInputTextareaHandle

interface ComposerSlots {
  /** A `ComposerQuote`, which makes room for itself. */
  quote?: ReactNode
  context?: ReactNode
  attachments?: ReactNode
  leading?: ReactNode
  configuration?: ReactNode
  /** Pass false when the surrounding workspace already renders a hint. */
  hint?: ReactNode
}

export interface ChatComposerProps {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  state: ComposerState
  placeholder: string
  disabled?: boolean
  /** Opt in only for authenticated drafts. A scope change discards pending audio. */
  transcriptionScope?: string
  /** Attachments or task parameters can make an empty text draft sendable. */
  allowEmpty?: boolean
  labels?: { submit?: string; stop?: string }
  slots?: ComposerSlots
  /** Let the user switch between a fixed draft height and automatic growth. */
  resizable?: boolean
  autoSize?: { minRows?: number; maxRows?: number }
  /** Files pasted into the draft; without it pasting files does nothing. */
  onPasteFile?: (files: FileList) => void
  /**
   * Takes the draft while a reply runs, to be sent once it is done. With it,
   * Enter queues instead of doing nothing, Escape stops the reply, and the
   * hint names the keys of each state.
   */
  onQueue?: (value: string) => void
  /** Why this draft cannot wait, e.g. it carries files. */
  queueBlocked?: string
  className?: string
}

/**
 * One editable draft, with submission and configuration owned by the caller.
 * Built on the prompt input pattern (adapted from AI Elements): context and
 * attachments above the draft, tools and the send/stop morph below it.
 */
export const ChatComposer = forwardRef<ChatComposerRef, ChatComposerProps>(
  function ChatComposer(
    {
      value,
      onChange,
      onSubmit,
      state,
      placeholder,
      disabled = false,
      transcriptionScope,
      allowEmpty = false,
      labels,
      slots,
      autoSize,
      resizable = false,
      onPasteFile,
      onQueue,
      queueBlocked,
      className,
    },
    ref,
  ) {
    const { t } = useTranslation()
    const [height, setHeight] = useState<number>()
    const recording = useChatTranscription(
      !disabled && state.kind === 'ready' ? transcriptionScope : undefined,
      (text) =>
        onChange(value + (value && !/\s$/.test(value) ? ' ' : '') + text),
    )
    const busy = recording.phase !== 'idle'
    const capturing = recording.phase === 'recording'
    const micLabel = capturing
      ? t('chat.composer.stopRecording')
      : t('chat.composer.startRecording')
    const status =
      recording.phase === 'requesting'
        ? t('chat.composer.requestingMic')
        : recording.phase === 'transcribing'
          ? t('chat.composer.transcribing')
          : capturing
            ? micLabel
            : undefined
    const written = Boolean(value.trim())
    // A reply runs that this draft could follow.
    const following = Boolean(onQueue) && !disabled && state.kind === 'running'
    const canQueue = following && written && !queueBlocked
    // The draft Enter was refused for: its reason is then announced as well.
    const [refused, setRefused] = useState<string | null>(null)
    // While an input method composes, neither Enter nor the button sends.
    const composing = useRef(false)
    const canSubmit =
      !disabled && !busy && state.kind === 'ready' && (allowEmpty || written)
    const submit = () => {
      if (composing.current || busy) return
      if (canSubmit) onSubmit(value)
      else if (canQueue) onQueue?.(value)
      else if (following && written) setRefused(value)
    }
    const stopOnEscape = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key !== 'Escape') return
      // Escape also cancels the candidates of an input method.
      if (composing.current || event.nativeEvent.isComposing) return
      // It closes an open layer first and stops the reply only without one.
      if (event.defaultPrevented || document.querySelector(OPEN_LAYER)) return
      if (busy) {
        event.preventDefault()
        recording.cancel()
      } else if (onQueue && state.kind === 'running') {
        event.preventDefault()
        state.stop()
      }
    }
    const reason =
      state.kind === 'blocked'
        ? state.reason
        : following && written
          ? queueBlocked
          : undefined
    const keys = !following
      ? 'chat.composer.keyboardHint'
      : written
        ? 'chat.composer.queueHint'
        : 'chat.composer.stopHint'
    return (
      <div
        className={cn('chat-composer', className)}
        data-composer-state={state.kind}
        onCompositionStartCapture={() => {
          composing.current = true
        }}
        onCompositionEndCapture={() => {
          composing.current = false
        }}
      >
        <PromptInput
          onSubmit={submit}
          onFiles={onPasteFile}
          data-composer-surface
        >
          {resizable && (
            <ComposerResizeHandle height={height} onHeight={setHeight} />
          )}
          {slots?.quote}
          {(slots?.context || slots?.attachments) && (
            <PromptInputHeader className="chat-composer-context">
              {slots.context}
              {slots.attachments}
            </PromptInputHeader>
          )}
          <PromptInputTextarea
            ref={ref}
            aria-label={placeholder}
            value={value}
            onChange={onChange}
            onKeyDown={stopOnEscape}
            placeholder={placeholder}
            disabled={disabled}
            manualHeight={resizable ? height : undefined}
            minRows={autoSize?.minRows ?? 2}
            maxRows={autoSize?.maxRows ?? 7}
          />
          <PromptInputFooter className="chat-composer-toolbar">
            <PromptInputTools>
              {slots?.leading}
              {recording.available && (!busy || capturing) && (
                <Button
                  type="button"
                  size="icon"
                  variant={capturing ? 'outline' : 'ghost'}
                  className="rounded-radius-full"
                  aria-label={micLabel}
                  title={micLabel}
                  onClick={capturing ? recording.stop : recording.start}
                >
                  {capturing ? (
                    <Square
                      aria-hidden="true"
                      className="size-icon-sm fill-current"
                    />
                  ) : (
                    <Mic aria-hidden="true" className="size-icon-sm" />
                  )}
                </Button>
              )}
              {busy && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="rounded-radius-full"
                  aria-label={t('chat.composer.cancelRecording')}
                  title={t('chat.composer.cancelRecording')}
                  onClick={recording.cancel}
                >
                  <X aria-hidden="true" className="size-icon-sm" />
                </Button>
              )}
            </PromptInputTools>
            <div className="flex min-w-0 items-center gap-space-xs">
              {slots?.configuration}
              {onQueue && (
                <span
                  className="composer-queue-slot"
                  data-open={canQueue || undefined}
                  inert={!canQueue}
                >
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="rounded-radius-full"
                    aria-label={t('chat.composer.queue')}
                    title={t('chat.composer.queue')}
                    onClick={(event) => {
                      // The button leaves with the draft; the next message
                      // is written where this one was.
                      event.currentTarget.form
                        ?.querySelector('textarea')
                        ?.focus({ preventScroll: true })
                      submit()
                    }}
                  >
                    <ListPlus aria-hidden="true" className="size-icon-sm" />
                  </Button>
                </span>
              )}
              <ComposerSendButton
                running={state.kind === 'running'}
                canSend={canSubmit}
                onSend={submit}
                onStop={() => {
                  if (state.kind === 'running') state.stop()
                }}
                sendLabel={labels?.submit ?? t('common.submit')}
                stopLabel={labels?.stop ?? t('chat.stream.stop')}
                className="rounded-radius-full"
              />
            </div>
          </PromptInputFooter>
        </PromptInput>
        {recording.error ? (
          <div className="chat-composer-hint" role="alert">
            {recording.error === 'microphoneError'
              ? t('chat.composer.microphoneError')
              : t('chat.composer.transcriptionError')}
          </div>
        ) : status ? (
          <output className="chat-composer-hint block">{status}</output>
        ) : (
          slots?.hint !== false && (
            <div
              className="chat-composer-hint"
              // Keys mean nothing on a touch screen.
              data-keys={(onQueue && !reason && !slots?.hint) || undefined}
            >
              {reason && refused === value ? (
                <span role="alert" className="text-fg">
                  {reason}
                </span>
              ) : (
                reason || (slots?.hint ?? t(keys))
              )}
            </div>
          )
        )}
      </div>
    )
  },
)
