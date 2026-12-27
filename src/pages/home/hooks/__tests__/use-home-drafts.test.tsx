import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  adoptDraft,
  currentHomeSession,
  NEW_CONVERSATION_DRAFT,
  resetHomeSession,
} from '../../session/home-session'
import { startNewThread } from '../../session/threads'
import { useHomeDrafts } from '../use-home-drafts'

let drafts: ReturnType<typeof useHomeDrafts>
let root: Root
let host: HTMLDivElement

function Surface({
  identity,
  draftKey,
}: {
  identity: string
  draftKey: string
}) {
  const current = useHomeDrafts(identity, draftKey)
  useEffect(() => {
    drafts = current
  }, [current])
  return null
}

const render = (identity: string, draftKey: string) =>
  act(async () =>
    root.render(<Surface identity={identity} draftKey={draftKey} />),
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  root = createRoot(host)
  await render('user-a:tenant-a', NEW_CONVERSATION_DRAFT)
})

afterEach(async () => {
  await act(async () => root.unmount())
  resetHomeSession()
  vi.unstubAllGlobals()
})

it('keeps a separate draft for each conversation', async () => {
  await act(async () => drafts.setDraft('reply for A'))
  await render('user-a:tenant-a', 'conversation-b')

  expect(drafts.draft).toBe('')

  await act(async () => drafts.setDraft('reply for B'))
  await render('user-a:tenant-a', NEW_CONVERSATION_DRAFT)

  expect(drafts.draft).toBe('reply for A')
})

it('clears a draft only while it still holds the submitted text', async () => {
  await act(async () => drafts.setDraft('first'))
  await act(async () => drafts.clearDraft(NEW_CONVERSATION_DRAFT, 'stale'))

  expect(drafts.draft).toBe('first')

  await act(async () => drafts.clearDraft(NEW_CONVERSATION_DRAFT, 'first'))

  expect(drafts.draft).toBe('')
})

const receiveId = (id: string) =>
  act(async () =>
    currentHomeSession().state.setState((state) => ({
      drafts: adoptDraft(state.drafts, id),
    })),
  )

it('moves the next draft along when a new conversation receives its id', async () => {
  await act(async () => drafts.setDraft('typed while the answer streams'))
  await receiveId('conversation-new')

  expect(drafts.draft).toBe('')

  await render('user-a:tenant-a', 'conversation-new')

  expect(drafts.draft).toBe('typed while the answer streams')
})

it('keeps the quote with the draft it belongs to, and moves it along', async () => {
  await act(async () => drafts.setQuote('A passage'))
  await render('user-a:tenant-a', 'conversation-b')
  expect(drafts.quote).toBe('')

  await receiveId('conversation-b')
  expect(drafts.quote).toBe('A passage')

  await act(async () => drafts.clearQuote('conversation-b', 'A passage'))
  expect(drafts.quote).toBe('')
})

it('drops the quote with the conversation it is from, and keeps the text', async () => {
  await act(async () => drafts.setDraft('Why?'))
  await act(async () => drafts.setQuote('A passage'))
  await act(async () => startNewThread(currentHomeSession()))
  expect(drafts.quote).toBe('')
  expect(drafts.draft).toBe('Why?')
})

it('takes a queued message back ahead of what is being written', async () => {
  await act(async () => drafts.setDraft('written since'))
  await act(async () => drafts.reopenMessage('> A passage\n\nWhy?'))
  expect(drafts.quote).toBe('A passage')
  expect(drafts.draft).toBe('Why?\n\nwritten since')
})

it('starts from empty drafts for another user or tenant', async () => {
  await act(async () => drafts.setDraft('private draft'))
  await render('user-b:tenant-a', NEW_CONVERSATION_DRAFT)

  expect(drafts.draft).toBe('')

  await render('user-a:tenant-a', NEW_CONVERSATION_DRAFT)

  expect(drafts.draft).toBe('')
})
