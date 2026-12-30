import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import type { Memory, MemoryMessage } from '@/types/memory'
import { MemoryMessagesPage } from '../MemoryMessagesPage'
import { MemorySettingsPage } from '../MemorySettingsPage'

const mock = vi.hoisted(() => ({
  messages: vi.fn(),
  check: vi.fn(),
  update: vi.fn(),
  forget: vi.fn(),
  save: vi.fn(),
  config: vi.fn(),
  capabilities: vi.fn(),
  isRead: true,
  inspected: [] as unknown[],
}))
vi.mock('@/hooks/use-memory', () => ({
  useMemoryDetail: () => ({ data: memory }),
  useMemoryConfig: () => ({
    data: mock.config(),
    isPending: false,
    isFetchedAfterMount: mock.isRead,
    isError: false,
    refetch: vi.fn(),
  }),
  useMessageList: (_id: string, params: { page_size: number }) =>
    params.page_size === 1 ? mock.check() : mock.messages(params),
  useUpdateMessageState: () => ({ mutate: mock.update, isPending: false }),
  useForgetMessage: () => ({ mutateAsync: mock.forget, isPending: false }),
  useUpdateMemory: () => ({ mutateAsync: mock.save, isPending: false }),
}))
vi.mock('@/hooks/use-memory-revisions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-memory-revisions')>()),
  useMemoryCapabilities: () => ({ data: mock.capabilities() }),
}))
vi.mock('@/hooks/use-default-model-request', () => ({
  useDefaultModelRequest: () => ({
    tenantInfo: { tenant_id: 'owner', embd_id: 'shared@Builtin' },
    builtinEmbedding: 'shared',
  }),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: {}, isPending: false, isError: false }),
}))
vi.mock('@/components/memory/memory-recall-panel', () => ({
  MemoryRecallPanel: ({ open }: { open: boolean }) =>
    open ? <p>recall-panel</p> : null,
}))
vi.mock('@/components/memory/memory-message-inspector', () => ({
  MemoryMessageInspector: ({ message }: { message: unknown }) => {
    if (message) mock.inspected.push(message)
    return null
  },
}))
vi.mock('@/components/memory/memory-source-pagination', () => ({
  MemorySourcePagination: ({ page }: { page: number }) => (
    <nav aria-label="pager">page {page}</nav>
  ),
}))

const memory = {
  id: 'm1',
  name: 'Support memory',
  avatar: '',
  memory_type: ['raw', 'semantic'],
  storage_type: 'table',
  tenant_id: 'owner',
  permissions: 'team',
  embd_id: 'bge-m3@BAAI',
  llm_id: 'gpt-4o@OpenAI',
  memory_size: 5242880,
  forgetting_policy: 'FIFO',
  temperature: 0.5,
  system_prompt: '',
  user_prompt: '',
} as unknown as Memory
const extract = {
  message_id: 11,
  source_id: 10,
  memory_id: 'm1',
  session_id: 'session-a',
  agent_name: 'Helper',
  message_type: 'semantic',
  valid_at: '2026-11-09',
  forget_at: 'None',
  status: true,
  content: 'Likes green tea',
} as MemoryMessage
const disabled = {
  ...extract,
  message_id: 12,
  status: false,
  content: 'Lives in Hangzhou',
} as MemoryMessage
const source = {
  ...extract,
  message_id: 10,
  message_type: 'raw',
  content: 'User Input: hi',
  extract: [extract, disabled],
} as MemoryMessage

const originalUser = useAuthStore.getState().user
let root: Root
let container: HTMLDivElement
const listMessages = (list: MemoryMessage[]) =>
  mock.messages.mockReturnValue({
    data: { message_list: list, total_count: list.length },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  })
const buttons = (scope: ParentNode = document.body) => [
  ...scope.querySelectorAll<HTMLButtonElement>('button'),
]
const byText = (text: string, scope?: ParentNode) =>
  buttons(scope).find((element) => element.textContent?.trim() === text)
const byLabel = (label: string) =>
  buttons().find((element) => element.getAttribute('aria-label') === label)

async function render(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/memory', element: <p>memory-list</p> },
      { path: '/agents', element: <p>agents</p> },
      { path: '/memory/:id', element: <MemoryMessagesPage /> },
      { path: '/memory/:id/settings', element: <MemorySettingsPage /> },
    ],
    { initialEntries: [path] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  return router
}

beforeEach(async () => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  mock.check.mockReturnValue({
    data: { message_list: [], total_count: 3 },
    isPending: false,
  })
  mock.config.mockReturnValue(memory)
  mock.isRead = true
  mock.inspected.length = 0
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  useAuthStore.setState({ user: originalUser })
})

it('heads the workspace with the memory identity and extraction model', async () => {
  listMessages([source])
  await render('/memory/m1')
  const head = container.querySelector('[data-slot="page-title-bar"]')!
  expect(head.querySelector('h1')?.textContent).toBe('Memory workspace')
  expect(head.textContent).toContain('Support memory')
  const avatar = head.querySelector('[data-slot="entity-avatar"] span')!
  expect(avatar.className).toContain('bg-avatar-8-bg')
  expect(avatar.querySelector('svg')).toBeTruthy()
  const model = head.querySelector('[data-slot="memory-model"]')!
  expect(model.textContent).toBe('gpt-4o')
  expect(model.querySelector('[data-slot="provider-logo"]')).toBeTruthy()
  expect(head.textContent).toContain('Raw, Semantic')
  const back = head.querySelector<HTMLAnchorElement>('a[href="/memory"]')!
  expect(back.textContent).toBe('All memory banks')
  await act(async () => byText('Test retrieval', head)!.click())
  expect(container.textContent).toContain('recall-panel')
})

it('keeps every record action on the entry cards', async () => {
  listMessages([source])
  await render('/memory/m1')
  const cards = container.querySelectorAll('article')
  expect(cards).toHaveLength(2)
  const dots = [...container.querySelectorAll('[data-slot="status-dot"]')]
  expect(dots.map((dot) => dot.getAttribute('data-tone'))).toEqual([
    'success',
    'neutral',
  ])
  await act(async () => byLabel('Toggle message 11')!.click())
  expect(mock.update).toHaveBeenCalledWith({
    memoryId: 'm1',
    messageId: 11,
    status: false,
  })
  await act(async () => byText('Source', cards[0])!.click())
  expect(mock.inspected.at(-1)).toBe(source)
  await act(async () => byText('Likes green tea', cards[0])!.click())
  expect(mock.inspected.at(-1)).toBe(extract)

  mock.forget.mockResolvedValue(undefined)
  await act(async () => byLabel('Forget record #12')!.click())
  const confirm = buttons(document.querySelector('[role="alertdialog"]')!)
  await act(async () =>
    confirm.find((b) => b.textContent === 'Forget')!.click(),
  )
  expect(mock.forget).toHaveBeenCalledWith({ memoryId: 'm1', messageId: 12 })

  const disabledFilter = [
    ...container.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
  ].find((radio) => radio.textContent?.startsWith('Disabled'))!
  expect(disabledFilter.textContent).toContain('1')
  await act(async () => disabledFilter.click())
  expect(container.querySelectorAll('article')).toHaveLength(1)
  expect(container.textContent).toContain('Lives in Hangzhou')
})

it('names the filter and the help like the buttons that open them', async () => {
  listMessages([source])
  await render('/memory/m1')
  for (const [button, name] of [
    [byText('Filter')!, 'Filter'],
    [
      byLabel('Page scope and lifecycle help')!,
      'Page scope and lifecycle help',
    ],
  ] as const) {
    await act(async () => button.click())
    expect(
      [...document.querySelectorAll('[role="dialog"]')].map((dialog) =>
        dialog.getAttribute('aria-label'),
      ),
    ).toContain(name)
  }
})

it('disables entry state changes in a managed bank without coordinated writes', async () => {
  mock.capabilities.mockReturnValueOnce({
    revisions: { managed: true, coordinated_state_changes: false },
  })
  listMessages([source])
  await render('/memory/m1')
  expect(byLabel('Toggle message 11')?.disabled).toBe(true)
  expect(byLabel('Forget record #12')?.disabled).toBe(true)
})

it('offers start paths when the memory has no messages yet', async () => {
  listMessages([])
  const router = await render('/memory/m1')
  const empty = container.querySelector('[data-slot="empty-start"]')!
  expect(empty.textContent).toContain('No messages')
  await act(async () =>
    buttons(empty)
      .find((button) => button.textContent?.startsWith('Tune memory'))!
      .click(),
  )
  expect(router.state.location.pathname).toBe('/memory/m1/settings')
})

it.each(['owner', 'member'])(
  'allows %s settings edits but only the owner to change sharing',
  async (actor) => {
    useAuthStore.setState({ user: { id: actor, tenant_id: 'owner' } } as never)
    listMessages([])
    mock.save.mockResolvedValue({ ...memory, name: 'Renamed memory' })
    await render('/memory/m1/settings')
    const head = container.querySelector('[data-slot="page-title-bar"]')!
    expect(head.querySelector('h1')?.textContent).toBe('Settings & policies')
    expect(
      head.querySelector<HTMLAnchorElement>('a[href="/memory/m1"]')
        ?.textContent,
    ).toBe('Support memory')
    expect(
      head.querySelector('[data-slot="status-dot"]')?.getAttribute('data-tone'),
    ).toBe('success')
    const rows = [
      ...container.querySelectorAll('[data-slot="memory-model-row"]'),
    ]
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('bge-m3@BAAI'),
      expect.stringContaining('gpt-4o@OpenAI'),
    ])
    expect(rows[1].querySelector('[data-slot="provider-logo"]')).toBeTruthy()

    const permission = byText('Team', container)!
    expect(permission.disabled).toBe(actor !== 'owner')
    const save = byText('Save', head)!
    expect(save.disabled).toBe(true)
    const name =
      container.querySelector<HTMLInputElement>('input[name="name"]')!
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!
      setter.call(name, 'Renamed memory')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(
      head.querySelector('[data-slot="status-dot"]')?.getAttribute('data-tone'),
    ).toBe('warning')
    await act(async () => save.click())
    await vi.waitFor(() => expect(mock.save).toHaveBeenCalled())
    const [{ id, data }] = mock.save.mock.calls[0]
    expect(id).toBe('m1')
    expect(data.name).toBe('Renamed memory')
    expect(data.permissions).toBeUndefined()
    expect(data.memory_type).toBeUndefined()
    expect(data.embd_id).toBeUndefined()
    expect(data.llm_id).toBeUndefined()
  },
)

it.each([
  { message_list: [] },
  { message_list: [source], total_count: 0 },
  { message_list: [], total_count: -1 },
])(
  'keeps protected settings locked on an unconfirmed empty page %j',
  async (data) => {
    mock.check.mockReturnValue({ data })
    await render('/memory/m1/settings')
    expect(
      container.querySelectorAll('[data-slot="memory-model-row"]'),
    ).toHaveLength(2)
  },
)

it('unlocks empty memories even when their storage limit is positive', async () => {
  mock.check.mockReturnValue({ data: { message_list: [], total_count: 0 } })
  await render('/memory/m1/settings')
  expect(
    container.querySelectorAll('[data-slot="memory-model-row"]'),
  ).toHaveLength(0)
  expect(byLabel('Embedding model')).toBeTruthy()
})

const type = (field: HTMLInputElement | HTMLTextAreaElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(field),
      'value',
    )!.set!.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
const nameField = () =>
  container.querySelector<HTMLInputElement>('input[name="name"]')!

it('asks before unsaved settings are left', async () => {
  listMessages([])
  const router = await render('/memory/m1/settings')
  await act(async () => void (await router.navigate('/memory')))
  expect(router.state.location.pathname).toBe('/memory')

  await act(async () => void (await router.navigate('/memory/m1/settings')))
  await type(nameField(), 'Renamed memory')
  await act(async () => void (await router.navigate('/memory')))
  expect(router.state.location.pathname).toBe('/memory/m1/settings')
  const dialog = document.querySelector('[role="alertdialog"]')!
  await act(async () => byText('Keep editing', dialog)!.click())
  expect(nameField().value).toBe('Renamed memory')
  await act(async () => void (await router.navigate('/memory')))
  await act(async () => byText('Leave without saving', document.body)!.click())
  expect(router.state.location.pathname).toBe('/memory')
})

it('opens no older copy of the settings while they are read again', async () => {
  mock.isRead = false
  await render('/memory/m1/settings')
  expect(container.querySelector('form')).toBeNull()
  expect(byText('Save')).toBeUndefined()
  expect(container.querySelector('h1')).toBeTruthy()
})

it('keeps what is typed while the settings are being saved', async () => {
  listMessages([])
  const saved = Promise.withResolvers<Memory>()
  mock.save.mockReturnValue(saved.promise)
  await render('/memory/m1/settings')
  await type(nameField(), 'Renamed memory')
  await act(async () => byText('Save')!.click())
  await vi.waitFor(() => expect(mock.save).toHaveBeenCalled())
  await type(nameField(), 'Renamed memory again')
  await act(async () => saved.resolve({ ...memory, name: 'Renamed memory' }))
  expect(nameField().value).toBe('Renamed memory again')
  expect(byText('Save')!.disabled).toBe(false)
})

it('follows the server in what was not touched when it is read again while typing', async () => {
  listMessages([])
  mock.save.mockResolvedValue({ ...memory, name: 'Renamed memory' })
  const router = await render('/memory/m1/settings')
  await type(nameField(), 'Renamed memory')
  // The page opened from the cache; what is stored has moved on since.
  mock.config.mockReturnValue({
    ...memory,
    name: 'Renamed elsewhere',
    description: 'Written by a colleague',
    system_prompt: 'Newer prompt',
  })
  await act(async () => void (await router.navigate('?again')))
  const description = container.querySelector<HTMLTextAreaElement>(
    'textarea[name="description"]',
  )!
  expect(description.value).toBe('Written by a colleague')
  expect(nameField().value).toBe('Renamed memory')

  await act(async () => byText('Save')!.click())
  await vi.waitFor(() => expect(mock.save).toHaveBeenCalled())
  expect(mock.save.mock.calls[0][0].data).toMatchObject({
    name: 'Renamed memory',
    description: 'Written by a colleague',
    system_prompt: 'Newer prompt',
  })
})

it('keeps a refused field and its message when the settings are read again', async () => {
  listMessages([])
  const router = await render('/memory/m1/settings')
  await type(nameField(), ' ')
  await act(async () => byText('Save')!.click())
  await vi.waitFor(() =>
    expect(nameField().getAttribute('aria-invalid')).toBe('true'),
  )
  mock.config.mockReturnValue({ ...memory, description: 'By a colleague' })
  await act(async () => void (await router.navigate('?again')))
  expect(nameField().value).toBe(' ')
  expect(nameField().getAttribute('aria-invalid')).toBe('true')
  // Set aside, the edit gives way to what is stored now.
  await act(async () => byLabel('Discard unsaved changes')!.click())
  expect(nameField().value).toBe('Support memory')
  expect(byText('Save')!.disabled).toBe(true)
})

it('keeps extraction prompt sizing local to each editor and saves only the text', async () => {
  const starting = {
    ...memory,
    system_prompt: 'Initial rules',
    user_prompt: 'An example',
  }
  const changed = {
    system_prompt: 'Rules\n  Preserve {source}',
    user_prompt: 'Prompt\n  {{ input }}',
  }
  mock.config.mockReturnValue(starting)
  const saved = Promise.withResolvers<Memory>()
  mock.save.mockReturnValue(saved.promise)
  listMessages([source])
  await render('/memory/m1/settings')
  expect(
    container.querySelector('textarea[name="description"]')?.classList,
  ).not.toContain('resize-y')
  await act(async () => byText('Extraction')!.click())
  const editor = (name: string) =>
    container.querySelector<HTMLTextAreaElement>(`textarea[name="${name}"]`)!
  for (const [name, rows] of [
    ['system_prompt', 8],
    ['user_prompt', 6],
  ] as const) {
    const field = editor(name)
    expect(field.value).toBe(starting[name])
    expect(field.rows).toBe(rows)
    expect(field.classList).toContain('resize-y')
    expect(field.classList).not.toContain('resize-none')
    await type(field, changed[name])
  }
  await act(async () => byText('Save')!.click())
  await vi.waitFor(() => expect(mock.save).toHaveBeenCalledOnce())
  const [{ data }] = mock.save.mock.calls[0]
  expect(data).toMatchObject(changed)
  expect(Object.keys(data).filter((key) => /height|rows/i.test(key))).toEqual(
    [],
  )
  await type(editor('system_prompt'), 'A newer draft')
  await act(async () => saved.resolve({ ...starting, ...changed }))
  expect(editor('system_prompt').value).toBe('A newer draft')
  expect(editor('user_prompt').value).toBe(changed.user_prompt)
})
