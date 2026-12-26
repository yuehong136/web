// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { DialogApp, UserInfo } from '@/types/api'
import type { MCPServer } from '@/types/mcp'

const person = (id: string, more: Partial<UserInfo> = {}) =>
  ({ id, tenant_id: 't', ...more }) as UserInfo

const choose = () =>
  useHomeStore.setState({
    selectedApps: [{ id: 'app' } as DialogApp],
    selectedMCPServers: [{ id: 'mcp' } as MCPServer],
    selectedModelId: 'model',
    selectedConversationId: 'conversation',
    question: { id: 1, text: 'secret', identity: 'a:t' },
  })

beforeEach(() => {
  useAuthStore.setState({ user: person('a') })
  choose()
})
afterEach(() => {
  useAuthStore.setState({ user: null })
  useHomeStore.getState().reset()
})

it('starts Home from scratch for the next person', () => {
  useHomeStore.getState().startNewConversation()
  choose()
  const { newChatRequest } = useHomeStore.getState()
  useAuthStore.setState({ user: person('b') })
  expect(useHomeStore.getState()).toMatchObject({
    selectedApps: [],
    selectedMCPServers: [],
    selectedModelId: '',
    selectedConversationId: null,
    question: null,
    // A lower number would hide the next request for a new conversation.
    newChatRequest,
  })
})

it('keeps the choices when only the profile or the token changes', () => {
  useAuthStore.setState({ user: person('a', { nickname: 'New' }), token: 'b' })
  expect(useHomeStore.getState()).toMatchObject({
    selectedApps: [{ id: 'app' }],
    selectedConversationId: 'conversation',
  })
})

it('never carries a retrieval override to a different app or conversation', () => {
  const {
    setRetrievalDepth,
    selectApp,
    selectConversation,
    startNewConversation,
    removeApp,
  } = useHomeStore.getState()
  for (const switchScope of [
    () => selectApp({ id: 'second' } as DialogApp),
    () => selectConversation('other'),
    startNewConversation,
    removeApp,
  ]) {
    setRetrievalDepth(4)
    expect(useHomeStore.getState().retrievalDepth).toBe(4)
    switchScope()
    expect(useHomeStore.getState().retrievalDepth).toBeUndefined()
  }
})
