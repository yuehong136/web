import { memo, useCallback, useEffect, useRef } from 'react'
import { AudioLines, Mic, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ChatComposer,
  type ChatComposerRef,
} from '@/components/chat/chat-composer'
import { PromptInputButton } from '@/components/patterns/chat/prompt-input'
import { SearchScope, type SearchScopeProps } from './search-scope'
import { useSearchDictation } from '../hooks/use-search-dictation'
// The search question is the page's hero: the tide ring while it has focus.
import '@/components/patterns/chat/tide-composer.css'

export interface SearchComposerProps {
  onSearch: (query: string) => void | boolean
  onStop: () => void
  isSearching: boolean
  placeholder?: string
  variant?: 'hero' | 'dock'
  scope?: SearchScopeProps
  unsaved?: boolean
  /** Changes when a start path filled in the question: the composer takes focus. */
  prefillVersion?: number
  /** The question being written; the page's draft owns it. */
  value: string
  onValueChange: (value: string) => void
}

function SearchComposer({
  onSearch,
  onStop,
  isSearching,
  placeholder,
  scope,
  unsaved,
  variant = 'dock',
  prefillVersion,
  value,
  onValueChange: update,
}: SearchComposerProps) {
  const { t } = useTranslation()
  const composer = useRef<ChatComposerRef>(null)
  const needsScope = scope?.ids.length === 0
  const appendTranscript = useCallback(
    (transcript: string) =>
      update(value.trim() ? `${value} ${transcript}` : transcript),
    [update, value],
  )
  const dictation = useSearchDictation(appendTranscript)
  useEffect(() => {
    if (!prefillVersion) return
    const input = composer.current?.inputElement
    input?.focus()
    input?.setSelectionRange(input.value.length, input.value.length)
  }, [prefillVersion])
  const submit = (message: string) => {
    if (isSearching || !message.trim()) return
    // A refused search keeps the question for another try.
    if (onSearch(message.trim()) !== false) update('')
  }
  return (
    <ChatComposer
      ref={composer}
      className={`tide-composer search-composer search-composer-${variant}`}
      value={value}
      onChange={update}
      onSubmit={submit}
      placeholder={placeholder ?? t('searchPage.workspace.placeholder')}
      state={
        isSearching
          ? { kind: 'running', stop: onStop }
          : needsScope
            ? {
                kind: 'blocked',
                reason: t('searchPage.workspace.scopeRequired'),
              }
            : { kind: 'ready' }
      }
      autoSize={{ minRows: variant === 'hero' ? 2 : 1, maxRows: 7 }}
      labels={{
        submit: t('searchPage.workspace.sendHint'),
        stop: t('searchPage.workspace.stop'),
      }}
      slots={{
        leading: (
          <>
            {scope && <SearchScope {...scope} />}
            <PromptInputButton
              iconOnly
              pressed={dictation.recording}
              aria-label={t(
                dictation.recording
                  ? 'searchPage.workspace.stopRecording'
                  : 'searchPage.workspace.speech',
              )}
              onClick={dictation.recording ? dictation.stop : dictation.start}
            >
              {dictation.recording ? (
                <AudioLines aria-hidden="true" />
              ) : (
                <Mic aria-hidden="true" />
              )}
            </PromptInputButton>
          </>
        ),
        configuration: value ? (
          <PromptInputButton
            iconOnly
            aria-label={t('common.clear')}
            onClick={() => {
              update('')
              composer.current?.inputElement?.focus()
            }}
          >
            <X aria-hidden="true" />
          </PromptInputButton>
        ) : undefined,
        hint: dictation.recording
          ? t('searchPage.workspace.recording')
          : isSearching
            ? t('searchPage.workspace.nextDraft')
            : unsaved
              ? t('searchPage.workspace.unsavedScope')
              : t('searchPage.workspace.inputHint'),
      }}
    />
  )
}

export default memo(SearchComposer)
