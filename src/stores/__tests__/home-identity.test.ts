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
  useAuthStore.setState({ user: person('b') })
  expect(useHomeStore.getState()).toMatchObject({
    selectedApps: [],
    selectedMCPServers: [],
    selectedModelId: '',
    question: null,
  })
})

it('keeps the choices when only the profile or the token changes', () => {
  useAuthStore.setState({ user: person('a', { nickname: 'New' }), token: 'b' })
  expect(useHomeStore.getState()).toMatchObject({
    selectedApps: [{ id: 'app' }],
    question: { text: 'secret' },
  })
})

// Another conversation resets it too, where Home follows its address.
it('never carries a retrieval override to a different app', () => {
  const { setRetrievalDepth, selectApp, removeApp, reset } =
    useHomeStore.getState()
  for (const switchScope of [
    () => selectApp({ id: 'second' } as DialogApp),
    removeApp,
    reset,
  ]) {
    setRetrievalDepth(4)
    expect(useHomeStore.getState().retrievalDepth).toBe(4)
    switchScope()
    expect(useHomeStore.getState().retrievalDepth).toBeUndefined()
  }
})
