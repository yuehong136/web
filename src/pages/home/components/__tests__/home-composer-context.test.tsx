import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { HomeComposer } from '@/pages/home/components/home-composer'
import { RecentAppConversations } from '@/pages/home/components/recent-app-conversations'
import { useHomeStore } from '@/stores/home'
import { useAuthStore } from '@/stores/auth'
import { setProductLanguage } from '@/locales/i18n'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { useFetchConversationsByDialog } from '@/hooks/use-chat-request'
import type { DialogApp, UserInfo } from '@/types/api'
import { HomeFrame } from './home-frame'

const queryState = vi.hoisted(() => ({
  modelPending: false,
  modelError: false,
  defaultError: false,
  defaultReference: '',
}))
const models = {
  provider: {
    tags: '',
    llm: [
      { name: 'model-a', type: 'chat', used_token: 0 },
      { name: 'model-b', type: 'chat', used_token: 0 },
    ],
  },
}
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({
    reference: queryState.defaultReference,
    isPending: false,
    isError: queryState.defaultError,
  }),
}))
vi.mock('@/hooks/use-llm-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-llm-request')>()),
  useFetchMyLLMs: () => ({
    myLLMs: queryState.modelError ? {} : models,
    isLoading: false,
    isPending: queryState.modelPending,
    isError: queryState.modelError,
  }),
}))
vi.mock('@/hooks/use-chat-request', () => ({
  useFetchConversationsByDialog: vi.fn(),
}))
vi.mock('../SkillPanel', () => ({ SkillPanel: () => null }))
vi.mock('@/components/chat/ChatModelSelector', () => ({
  ChatModelSelector: (props: { loading?: boolean }) => (
    <output data-model-loading={props.loading} />
  ),
}))

let root: Root
let container: HTMLDivElement
const show = (node: ReactNode) => root.render(<HomeFrame>{node}</HomeFrame>)
function Surface() {
  const [value, onChange] = useState('草稿 draft')
  return (
    <HomeComposer
      value={value}
      onChange={onChange}
      onSend={() => undefined}
      request={{ phase: 'idle' }}
      placement="welcome"
    />
  )
}
beforeEach(async () => {
  Object.assign(queryState, {
    modelPending: false,
    modelError: false,
    defaultError: false,
    defaultReference: '',
  })
  stubChatDOM()
  await setProductLanguage('en-US')
  useHomeStore.getState().reset()
  useHomeStore.getState().setSelectedModelId('model-a')
  useAuthStore.setState({
    user: { id: 'user-a', tenant_id: 'tenant-a' } as UserInfo,
  })
  vi.mocked(useFetchConversationsByDialog).mockReturnValue({
    conversations: [],
    isLoading: false,
    isError: false,
    error: null,
    paging: {
      hasMore: false,
      loading: false,
      failed: false,
      onLoadMore: () => undefined,
    },
    refetch:
      vi.fn<ReturnType<typeof useFetchConversationsByDialog>['refetch']>(),
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  useHomeStore.getState().reset()
  useAuthStore.setState({ user: null })
  vi.unstubAllGlobals()
})

it.each([
  ['takes the focus of the card that opened it', false],
  ['does not bring up the keyboard of a phone', true],
])('below a reopened conversation of this visit %s', async (_, coarse) => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: coarse && query.includes('coarse'),
    }),
  )
  await act(async () =>
    show(
      <HomeComposer
        value=""
        onChange={() => undefined}
        onSend={() => undefined}
        request={{ phase: 'idle' }}
        placement="conversation"
      />,
    ),
  )
  expect(document.activeElement).toBe(
    coarse ? document.body : container.querySelector('textarea'),
  )
})

it('avoids repeating the model picker as a standalone scope disclosure', async () => {
  await act(async () => show(<Surface />))
  expect(useHomeStore.getState().selectedModelId).toBe('model-a')
  expect(container.querySelector('[data-context-stage="selected"]')).toBeNull()
})

const inspectContext = async () => {
  await act(async () => vi.dynamicImportSettled())
  const button = container.querySelector<HTMLButtonElement>(
    '[data-context-stage="selected"]',
  )!
  await act(async () => button.click())
  return document.querySelector<HTMLElement>('[data-context-card="selected"]')!
}

it('expands real selected scope and retains the live draft across language and model changes', async () => {
  useHomeStore.getState().selectSkill({
    id: 'server-a',
    name: 'Actual server',
    server_type: 'sse',
    url: 'https://fixture.invalid',
  })
  await act(async () => show(<Surface />))
  const input = container.querySelector('textarea')!
  const details = await inspectContext()
  expect(details.textContent).toContain('model-a')
  expect(details.textContent).toContain('Actual server')
  expect(
    details.querySelectorAll('[data-context-availability=unknown]'),
  ).toHaveLength(2)
  expect(details.textContent).toContain('Selected')
  await act(async () => {
    useHomeStore.getState().setSelectedModelId('model-b')
    await setProductLanguage('zh-CN')
  })
  expect(container.querySelector('textarea')).toBe(input)
  expect(input.value).toBe('草稿 draft')
  expect(document.querySelector('[data-context-card]')).toBe(details)
  expect(details.textContent).toContain('model-b')
  expect(details.textContent).not.toContain('model-a')
  expect(details.textContent).not.toContain('Turn context')
  const remove = details.querySelector<HTMLButtonElement>('li button')!
  await act(async () => remove.click())
  expect(useHomeStore.getState().selectedMCPIds).toEqual([])
  expect(document.querySelector('[data-context-card]')).toBeNull()
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('草稿 draft')
})

it('discloses app bindings and knowledge names rather than the unsent fallback model', async () => {
  useHomeStore.setState({
    selectedAppIds: ['app-a'],
    selectedApps: [
      {
        id: 'app-a',
        name: 'Actual app',
        llm_id: 'bound-model',
        kb_ids: ['kb-a'],
        kb_names: ['Actual knowledge'],
      } as DialogApp,
    ],
    selectedModelId: 'unsent-fallback',
    selectedMCPIds: ['unsent-server'],
  })
  await act(async () => show(<Surface />))
  const details = await inspectContext()
  expect(details.textContent).toContain('Actual app')
  expect(details.textContent).toContain('bound-model')
  expect(details.textContent).toContain('Actual knowledge')
  expect(details.textContent).toContain('Set by the app')
  expect(
    details.querySelector('[data-context-origin="inherited"] button'),
  ).toBeNull()
  expect(details.textContent).not.toContain('unsent-')
})

it('continues only real app conversations from the available history response', async () => {
  useHomeStore.setState({
    selectedApps: [{ id: 'app-a', name: 'Actual app' } as DialogApp],
  })
  vi.mocked(useFetchConversationsByDialog).mockReturnValue({
    conversations: [
      { id: 'older', name: 'Older conversation', update_time: 1 },
      { id: 'newer', title: 'Newer conversation', update_time: 2 },
    ],
    isLoading: false,
    isError: false,
    error: null,
    paging: {
      hasMore: false,
      loading: false,
      failed: false,
      onLoadMore: () => undefined,
    },
    refetch:
      vi.fn<ReturnType<typeof useFetchConversationsByDialog>['refetch']>(),
  })
  await act(async () => show(<RecentAppConversations />))
  // Links, so that one can be opened in another tab.
  const links = [...container.querySelectorAll('a')].map((link) => [
    link.textContent,
    link.getAttribute('href'),
  ])
  expect(links).toEqual([
    ['Newer conversation', '/home/app-a/newer'],
    ['Older conversation', '/home/app-a/older'],
  ])
  expect(useFetchConversationsByDialog).toHaveBeenCalledWith('app-a')
  vi.mocked(useFetchConversationsByDialog).mockReturnValue({
    conversations: [],
    isLoading: false,
    isError: false,
    error: null,
    paging: {
      hasMore: false,
      loading: false,
      failed: false,
      onLoadMore: () => undefined,
    },
    refetch:
      vi.fn<ReturnType<typeof useFetchConversationsByDialog>['refetch']>(),
  })
  await act(async () => show(<RecentAppConversations />))
  expect(container.querySelector('section')).toBeNull()
})

for (const failedQuery of ['models', 'defaults'] as const) {
  it(`retains the cached user model selection when ${failedQuery} refresh fails`, async () => {
    queryState.defaultReference = 'model-a'
    useHomeStore.getState().setSelectedModelId('model-b')
    await act(async () => show(<Surface />))
    expect(useHomeStore.getState().selectedModelId).toBe('model-b')
    const setSelected = vi.spyOn(useHomeStore.getState(), 'setSelectedModelId')
    queryState.modelError = failedQuery === 'models'
    queryState.defaultError = failedQuery === 'defaults'
    if (failedQuery === 'defaults') {
      // A successful complete inventory can lack an old saved selection; a failed default read still cannot authorize a replacement.
      useHomeStore.setState({ selectedModelId: 'unavailable-user-choice' })
    }
    const selected = useHomeStore.getState().selectedModelId
    await act(async () => show(<Surface />))
    expect(useHomeStore.getState().selectedModelId).toBe(selected)
    expect(setSelected).not.toHaveBeenCalled()
    expect(container.querySelector('textarea')!.value).toBe('草稿 draft')
    setSelected.mockRestore()
  })
}

it('keeps pending or paused model inventory unresolved through owner changes and retry', async () => {
  queryState.modelPending = true
  useHomeStore.setState({ selectedModelId: '' })
  await act(async () => show(<Surface />))
  expect(
    container
      .querySelector('[data-model-loading]')
      ?.getAttribute('data-model-loading'),
  ).toBe('true')
  expect(useHomeStore.getState().selectedModelId).toBe('')
  await act(async () => {
    useAuthStore.setState({
      user: { id: 'user-b', tenant_id: 'tenant-b' } as UserInfo,
    })
    show(<Surface />)
  })
  expect(
    container
      .querySelector('[data-model-loading]')
      ?.getAttribute('data-model-loading'),
  ).toBe('true')
  queryState.modelPending = false
  queryState.modelError = true
  await act(async () => show(<Surface />))
  expect(useHomeStore.getState().selectedModelId).toBe('')
  queryState.modelError = false
  await act(async () => show(<Surface />))
  expect(useHomeStore.getState().selectedModelId).toBe('model-a')
})
