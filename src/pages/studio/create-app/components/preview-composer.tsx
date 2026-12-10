import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { ChatComposer } from '@/components/chat/chat-composer'
import { useChatDraftText, type ChatDraft } from '@/lib/chat/draft-store'
import type { PreviewStatus } from '../editor-state'

export interface PreviewComposerProps {
  draft: ChatDraft
  status: PreviewStatus
  isStreaming: boolean
  /** The saved configuration is not the one under test, or it is being saved. */
  blocked: boolean
  onSubmit: (value: string) => void
  onStop: () => void
}

const AUTO_SIZE = { minRows: 2, maxRows: 6 }

/**
 * The test chat's composer on the preview's draft. It alone follows the text,
 * so typing renders neither the pane nor the editor around it; and with props
 * that stay the same while the configuration is edited, it is skipped then.
 */
export const PreviewComposer = memo(function PreviewComposer({
  draft,
  status,
  isStreaming,
  blocked,
  onSubmit,
  onStop,
}: PreviewComposerProps) {
  const { t } = useTranslation()
  const value = useChatDraftText(draft)
  const change = useCallback(
    (text: string) => draft.setState(text, true),
    [draft],
  )
  return (
    <ChatComposer
      value={value}
      onChange={change}
      placeholder={t('studio.editor.messagePlaceholder')}
      onSubmit={onSubmit}
      state={
        isStreaming
          ? { kind: 'running', stop: onStop }
          : blocked
            ? { kind: 'blocked' }
            : { kind: 'ready' }
      }
      labels={{
        submit: t('studio.editor.send'),
        stop: t('studio.editor.stop'),
      }}
      slots={{
        hint: isStreaming
          ? t(`studio.editor.${status}`)
          : t('studio.editor.keyboardHint'),
      }}
      autoSize={AUTO_SIZE}
    />
  )
})
