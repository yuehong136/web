import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ROUTES } from '@/constants'
import { useHomeStore, type HomeQuestion } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import { useStartingModel } from './use-starting-model'

interface HomeQuestionOptions {
  identity: string
  /** The saved conversation that is open, and its app. */
  conversationId: string | null
  app?: DialogApp
  /** An answer is running, a send is being accepted, or messages are queued. */
  busy: boolean
  /** The shown conversation has no messages yet. */
  isEmpty: boolean
  /** The unsent text of the shown conversation. */
  draft: string
  setDraft: (update: (draft: string) => string) => void
  startNewChat: () => void
  /** Fetches the conversation view, so sending never shows a placeholder. */
  loadView: () => Promise<void>
  /** Sends through Home's own gate; false when it was turned down. */
  send: (text: string) => Promise<void> | false
}

const focusComposer = () =>
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>(
        '[data-home-composer] textarea, [data-composer-entrance] textarea',
      )
      ?.focus(),
  )

/**
 * Answers a question asked in the command palette, once.
 *
 * With an answer running it only joins what is being written there. Otherwise
 * it opens a new conversation and waits in the composer, in sight, until the
 * model list and the conversation view are there, then sends itself. Editing
 * it or opening something else meanwhile makes it an ordinary draft.
 *
 * A draft that was there before is neither sent nor replaced: the question
 * goes out beside it, or below it where no model is ready.
 */
export function useHomeQuestion({
  identity,
  conversationId,
  app,
  busy,
  isEmpty,
  draft,
  setDraft,
  startNewChat,
  loadView,
  send,
}: HomeQuestionOptions) {
  const { question, takeQuestion, selectApp, selectedApps, selectedModelId } =
    useHomeStore()
  const navigate = useNavigate()
  const { state: visit } = useLocation()
  const asked = question && visit?.question === question.id ? question : null
  const startingModel = useStartingModel()
  const ready = selectedApps.length > 0 || selectedModelId !== ''
  const waiting = useRef<string | null>(null)
  const leftFor = useRef<HomeQuestion['id'] | null>(null)
  const [viewLoaded, setViewLoaded] = useState(false)

  useEffect(() => {
    if (asked) void loadView().then(() => setViewLoaded(true))
  }, [asked, loadView])

  useEffect(() => {
    if (asked) {
      if (asked.identity !== identity) {
        takeQuestion()
        return
      }
      if (!busy && conversationId) {
        // Leaves the saved conversation first, not its app; the question
        // follows with the draft and the send of a new one. The address
        // changes in a transition, so Home may render again before it does.
        if (leftFor.current === asked.id) return
        leftFor.current = asked.id
        if (app) selectApp(app)
        navigate(ROUTES.HOME, { state: visit, replace: true })
        return
      }
      takeQuestion()
      focusComposer()
      const hasDraft = draft.trim() !== ''
      if (!busy) {
        startNewChat()
        if (hasDraft && ready && send(asked.text) !== false) return
        if (!hasDraft) waiting.current = asked.text
      }
      setDraft((current) =>
        hasDraft ? `${current}\n\n${asked.text}` : asked.text,
      )
      return
    }

    const text = waiting.current
    if (text === null) return
    const movedOn =
      busy || !isEmpty || conversationId !== null || draft !== text
    if (!movedOn && !(ready ? viewLoaded : startingModel === null)) return
    waiting.current = null
    if (!movedOn && ready && send(text) !== false) setDraft(() => '')
  }, [
    asked,
    identity,
    conversationId,
    app,
    busy,
    isEmpty,
    draft,
    ready,
    startingModel,
    viewLoaded,
    visit,
    navigate,
    selectApp,
    takeQuestion,
    startNewChat,
    setDraft,
    send,
  ])
}
