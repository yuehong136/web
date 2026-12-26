import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { PencilLine } from 'lucide-react'
import { MessageAction } from '@/components/patterns/chat/message'
import {
  PromptInput,
  PromptInputFooter,
  PromptInputTextarea,
  type PromptInputTextareaHandle,
} from '@/components/patterns/chat/prompt-input'
import { Button } from '@/components/ui/button'
import { splitQuote, withQuote } from '@/lib/chat/quoted-question'
import { ComposerQuote } from './composer-quote'

/** The newest question, edited where it stands. Enter asks it again. */
function QuestionEditor({
  question,
  onSubmit,
  onCancel,
}: {
  question: string
  /** Returns false when it was not accepted: the text then stays here. */
  onSubmit: (text: string) => boolean
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const [initial] = useState(() => splitQuote(question))
  const [quote, setQuote] = useState(initial.quote)
  const [text, setText] = useState(initial.question)
  const input = useRef<PromptInputTextareaHandle>(null)
  useLayoutEffect(() => {
    const end = initial.question.length
    input.current?.focus()
    input.current?.inputElement?.setSelectionRange(end, end)
  }, [initial])
  const submit = () => {
    if (text.trim()) onSubmit(withQuote(quote, text.trim()))
  }
  return (
    <PromptInput
      onSubmit={submit}
      data-question-editor
      className="w-full animate-in duration-(--motion-menu) ease-(--ease-out) fade-in-0"
    >
      <ComposerQuote quote={quote} onRemove={() => setQuote('')} />
      <PromptInputTextarea
        ref={input}
        aria-label={t('chat.edit.label')}
        value={text}
        onChange={setText}
        minRows={1}
        maxRows={10}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
          event.preventDefault()
          onCancel()
        }}
      />
      <PromptInputFooter className="flex-wrap">
        <span className="min-w-0 flex-1 basis-40 px-space-sm text-xs text-fg-subtle">
          {t('chat.edit.hint')}
        </span>
        <span className="flex shrink-0 gap-space-xs">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!text.trim()}
            onClick={submit}
          >
            {t('chat.edit.resend')}
          </Button>
        </span>
      </PromptInputFooter>
    </PromptInput>
  )
}

/**
 * Lets a question be edited in its row. While `onEdit` is given it can be:
 * show `button` with the row's actions and, once it is pressed, `editor` in
 * place of the question.
 */
export function useQuestionEdit(
  question: string,
  onEdit?: (text: string) => boolean,
): { button: ReactNode; editor: ReactNode } {
  const { t } = useTranslation()
  const [wantsEdit, setWantsEdit] = useState(false)
  const editable = Boolean(onEdit)
  // A newer turn, or an answer being written, ends the edit.
  if (wantsEdit && !editable) setWantsEdit(false)
  const editing = wantsEdit && editable
  const trigger = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  useLayoutEffect(() => {
    if (editing || !returnFocus.current) return
    returnFocus.current = false
    trigger.current?.focus()
  }, [editing])
  const cancel = useCallback(() => {
    returnFocus.current = true
    setWantsEdit(false)
  }, [])
  const button = useMemo(
    () =>
      editable ? (
        <MessageAction
          ref={trigger}
          label={t('chat.edit.action')}
          onClick={() => setWantsEdit(true)}
        >
          <PencilLine aria-hidden="true" className="size-icon-sm" />
        </MessageAction>
      ) : null,
    [editable, t],
  )
  return {
    button,
    editor:
      editing && onEdit ? (
        <QuestionEditor
          question={question}
          onSubmit={onEdit}
          onCancel={cancel}
        />
      ) : null,
  }
}
