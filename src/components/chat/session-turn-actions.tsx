import { createContext, useContext, useState, useRef, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { changeSessionTurn, type TurnChange } from '@/api/session-turn'
import type { SessionTurn } from '@/lib/chat/session-turn'
import { chatKeys } from '@/hooks/use-chat-request'
import { toast } from '@/lib/toast'
import { MessageAction } from '@/components/patterns/chat/message'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Textarea } from '@/components/ui/textarea'
import { useChatWorkspace } from './chat-workspace-context'

export interface TurnScope {
  chatId: string
  sessionId: string
  busy: boolean
  run: (task: () => Promise<void>) => Promise<void> | false
  apply: (turn: SessionTurn, updated: SessionTurn | null) => void
}

export const SessionTurnContext = createContext<TurnScope | null>(null)

export function SessionTurnActions({
  turn,
  messageId,
}: {
  turn: SessionTurn
  messageId: string
}) {
  const scope = useContext(SessionTurnContext)
  return scope ? (
    <Actions scope={scope} turn={turn} messageId={messageId} />
  ) : null
}

function Actions({
  scope,
  turn,
  messageId,
}: {
  scope: TurnScope
  turn: SessionTurn
  messageId: string
}) {
  const { t } = useTranslation()
  const { chatId, sessionId, busy } = scope
  const client = useQueryClient()
  const workspace = useChatWorkspace()
  const [dialog, setDialog] = useState<'delete' | 'dislike' | null>(null)
  const [comment, setComment] = useState('')
  const [failed, setFailed] = useState(false)
  const active = useRef<SessionTurn | null>(null)
  useEffect(() => {
    active.current = turn
    return () => {
      active.current = null
    }
  }, [chatId, sessionId, turn])
  const open = (action: typeof dialog) => {
    setFailed(false)
    setComment(turn.feedback ?? '')
    setDialog(action)
  }
  const submit = (change: TurnChange) => {
    if (busy) return
    setFailed(false)
    void scope.run(async () => {
      try {
        const result = await changeSessionTurn(
          chatId,
          sessionId,
          turn.id,
          change,
        )
        if (active.current !== turn) return
        setDialog(null)
        if (!result) workspace?.clearMessage?.(messageId)
        scope.apply(turn, result)
        for (const queryKey of [
          chatKeys.conversationDetail(sessionId),
          chatKeys.conversationsByDialog(chatId),
          chatKeys.dialogConversations(chatId),
        ])
          void client.invalidateQueries({ queryKey })
        toast.success(
          t(result ? 'chat.actions.feedbackSaved' : 'chat.actions.turnDeleted'),
        )
      } catch {
        if (active.current !== turn) return
        if (dialog) setFailed(true)
        else toast.error(t('chat.actions.turnFailed'))
      }
    })
  }
  const deleting = dialog === 'delete'
  return (
    <>
      <MessageAction
        label={t('chat.actions.like')}
        disabled={busy || turn.thumbup === true}
        aria-pressed={turn.thumbup === true}
        onClick={() => submit({ thumbup: true })}
      >
        <ThumbsUp
          aria-hidden
          fill={turn.thumbup === true ? 'currentColor' : 'none'}
        />
      </MessageAction>
      <MessageAction
        label={t('chat.actions.dislike')}
        disabled={busy}
        aria-pressed={turn.thumbup === false}
        onClick={() => open('dislike')}
      >
        <ThumbsDown
          aria-hidden
          fill={turn.thumbup === false ? 'currentColor' : 'none'}
        />
      </MessageAction>
      <MessageAction
        label={t('chat.actions.deleteTurn')}
        disabled={busy}
        onClick={() => open('delete')}
      >
        <Trash2 aria-hidden />
      </MessageAction>
      {dialog && (
        <ConfirmDialog
          open
          onOpenChange={() => open(null)}
          pending={busy}
          title={t(
            deleting ? 'chat.actions.deleteTurn' : 'chat.actions.dislike',
          )}
          description={t(
            deleting
              ? 'chat.actions.deleteTurnHint'
              : 'chat.actions.feedbackHint',
          )}
          variant={deleting ? 'destructive' : 'default'}
          confirmLabel={t(deleting ? 'common.delete' : 'common.submit')}
          onConfirm={() =>
            submit(
              deleting
                ? null
                : {
                    thumbup: false,
                    ...(comment.trim() ? { feedback: comment.trim() } : {}),
                  },
            )
          }
        >
          {!deleting && (
            <Textarea
              aria-label={t('chat.actions.feedbackHint')}
              value={comment}
              disabled={busy}
              onChange={(e) => setComment(e.target.value)}
            />
          )}
          {failed && (
            <p role="alert" className="text-sm text-danger-fg">
              {t('chat.actions.turnFailed')}
            </p>
          )}
        </ConfirmDialog>
      )}
    </>
  )
}
