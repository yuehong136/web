import { useEffect, useRef, useState, type RefObject } from 'react'
import { answerStatusTone } from '@/lib/chat/answer-status'
import { getRunPhaseNotice } from '@/lib/streaming'
import { toast } from '@/lib/toast'
import i18n from '@/locales/i18n'
import { runPhaseKind } from '../components/explore-run-notice'
import {
  exploreMessageKey,
  type ExploreConversation,
} from './use-explore-conversation'
import type { ExploreSend } from './use-explore-send'

/**
 * Asks a question again in place of its answer. The service replaces its
 * history only once the new answer is complete, so until then the replaced
 * turns are kept and come back if there is none. An edited question stays
 * instead, with a way to retry: it holds what the reader has written.
 */
export function useExploreAskAgain({
  conversation,
  send,
  blocked,
  threadRoot,
  onAsked,
}: {
  conversation: ExploreConversation
  send: ExploreSend
  /** Something else is writing to the conversation. */
  blocked: boolean
  threadRoot: RefObject<HTMLElement | null>
  /** The control that asked leaves with the old turn. */
  onAsked: () => void
}) {
  const { transcript, ended } = conversation
  // What is asked about stays apart from whether it is: the dialog still
  // shows it while it closes.
  const [confirming, setConfirming] = useState(false)
  const [target, setTarget] = useState<{
    answer: number
    laterTurns: number
    trigger: Element | null
  }>({ answer: 0, laterTurns: 0, trigger: null })
  /** The question asked again, for its place if its later turns come back. */
  const asked = useRef<string | null>(null)

  const ask = (answer: number, edited?: string): boolean => {
    const messages = transcript.getMessages()
    const question = messages[answer - 1]
    if (blocked || question?.role !== 'user') return false
    const { content, runPhase } = messages[answer]
    const finished =
      content.trim() !== '' && (!runPhase || runPhase === 'completed')
    const isLatest = answer === messages.length - 1
    const text = edited ?? question.content
    const changed = text !== question.content
    const accepted = send(text, {
      base: messages.slice(0, answer - 1),
      questionId: question.id,
      files: question.files,
      thinkingMode: question.thinkingMode,
      retrievalDepth: question.retrievalDepth,
      docIds: question.docIds,
      edited: changed,
      restore: !changed && (finished || !isLatest) ? messages : undefined,
    })
    if (accepted === false) return false
    asked.current = isLatest ? null : exploreMessageKey(question, answer - 1)
    // On a touch screen the focus would bring up the keyboard.
    if (!window.matchMedia?.('(pointer: coarse)').matches) onAsked()
    return true
  }

  const regenerate = (answer: number) => {
    const laterTurns = transcript
      .getMessages()
      .slice(answer + 1)
      .filter((message) => message.role === 'user').length
    if (!laterTurns) {
      ask(answer)
    } else if (!blocked) {
      setTarget({ answer, laterTurns, trigger: document.activeElement })
      setConfirming(true)
    }
  }

  useEffect(() => {
    if (!ended?.restored) return
    const back = i18n.t('explore.regenerate.restored')
    const notice = getRunPhaseNotice(ended.phase)
    const kind = runPhaseKind(ended.phase)
    const tone = kind ? answerStatusTone(kind) : 'neutral'
    if (!notice || tone === 'neutral') toast.info(back)
    else toast[tone](i18n.t(notice), { description: back })
    // The thread is long again: show the turn this was about, not its end.
    const turns =
      threadRoot.current?.querySelectorAll<HTMLElement>('[data-turn-id]')
    Array.from(turns ?? [])
      .find((turn) => turn.dataset.turnId === asked.current)
      ?.scrollIntoView?.({ block: 'start' })
  }, [ended, threadRoot])

  return {
    regenerate,
    /** The newest question, in new words. False when it was not accepted. */
    askEdited: (text: string) => ask(transcript.getMessages().length - 1, text),
    confirming,
    setConfirming,
    laterTurns: target.laterTurns,
    /**
     * Where a cancelled question leaves the focus. A confirmed one removes it,
     * and must name it all the same: without one the closing dialog looks for
     * an older control and takes the focus from the composer.
     */
    returnFocus: target.trigger instanceof HTMLElement ? target.trigger : null,
    confirm: () => {
      setConfirming(false)
      // Once the dialog has let go of the focus.
      requestAnimationFrame(() => ask(target.answer))
    },
  }
}
