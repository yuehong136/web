import {
  forwardRef,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ListPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ComposerSendButton } from './composer-send-button'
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
  /** Attachments or task parameters can make an empty text draft sendable. */
  allowEmpty?: boolean
  labels?: { submit?: string; stop?: string }
  slots?: ComposerSlots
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

/** Escape closes an open layer first; it stops the reply only without one. */
const OPEN_LAYER =
  '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],dialog[open]'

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
      allowEmpty = false,
      labels,
      slots,
      autoSize,
      onPasteFile,
      onQueue,
      queueBlocked,
      className,
    },
    ref,
  ) {
    const { t } = useTranslation()
    const written = Boolean(value.trim())
    // A reply runs that this draft could follow.
    const following = Boolean(onQueue) && !disabled && state.kind === 'running'
    const canQueue = following && written && !queueBlocked
    // The draft Enter was refused for: its reason is then announced as well.
    const [refused, setRefused] = useState<string | null>(null)
    // While an input method composes, neither Enter nor the button sends.
    const composing = useRef(false)
    const canSubmit =
      !disabled && state.kind === 'ready' && (allowEmpty || written)
    const submit = () => {
      if (composing.current) return
      if (canSubmit) onSubmit(value)
      else if (canQueue) onQueue?.(value)
      else if (following && written) setRefused(value)
    }
    const stopOnEscape = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key !== 'Escape' || !onQueue || state.kind !== 'running') return
      // Escape also cancels the candidates of an input method.
      if (composing.current || event.nativeEvent.isComposing) return
      if (event.defaultPrevented || document.querySelector(OPEN_LAYER)) return
      event.preventDefault()
      state.stop()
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
            minRows={autoSize?.minRows ?? 2}
            maxRows={autoSize?.maxRows ?? 7}
          />
          <PromptInputFooter className="chat-composer-toolbar">
            <PromptInputTools>{slots?.leading}</PromptInputTools>
            <div className="flex min-w-0 items-center gap-space-xs">
              {slots?.configuration}
              <div className="flex items-center">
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
            </div>
          </PromptInputFooter>
        </PromptInput>
        {slots?.hint !== false && (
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
        )}
      </div>
    )
  },
)
