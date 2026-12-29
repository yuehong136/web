// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  afterEach,
  beforeEach,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest'
import { APIError } from '@/api/client-types'
import { useAuthStore } from '@/stores/auth'
import { langfuseAPI } from '@/api/langfuse'
import { createQueryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import { MemoryRouter } from 'react-router'
import { ApiKeysPage } from '@/pages/settings/api-keys/api-keys-page'
import type { SystemAPIToken } from '@/types/api'

const mocks = vi.hoisted(() => ({
  getTokenList: vi.fn(),
  deleteToken: vi.fn(),
  createToken: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  notify: vi.fn(),
}))
vi.mock('@/api/system', () => ({
  systemAPI: {
    getTokenList: mocks.getTokenList,
    deleteToken: mocks.deleteToken,
    createToken: mocks.createToken,
  },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error, warning: mocks.warning },
}))
const apiKey = (name: string, token: string): SystemAPIToken => ({
  tenant_id: 'shared-tenant',
  token,
  beta: '',
  name,
  create_time: 1,
  create_date: '2026-01-01T00:00:00Z',
  update_time: null,
  update_date: null,
})
const serverError = () => new APIError(500, 'SERVER_ERROR', 'token-second')

let root: Root
let container: HTMLDivElement
let consoleError: MockInstance<typeof console.error>
let nativeConfirm: MockInstance<typeof window.confirm>

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.clearAllMocks()
  nativeConfirm = vi.spyOn(window, 'confirm')
  consoleError = vi.spyOn(console, 'error')
  mocks.getTokenList.mockResolvedValue([
    apiKey('First key', 'token-first'),
    apiKey('Second key', 'token-second'),
  ])
  mocks.deleteToken.mockResolvedValue(true)
  mocks.createToken.mockResolvedValue(apiKey('Second key', 'token-new'))
  await setProductLanguage('zh-CN')
  const client = createQueryClient({ notifyMutationError: mocks.notify })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ApiKeysPage />
        </QueryClientProvider>
      </MemoryRouter>,
    ),
  )
  await waitFor(() => rows()[0])
})
afterEach(async () => {
  expect(nativeConfirm).not.toHaveBeenCalled()
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

const rows = () =>
  Array.from(document.querySelectorAll('[data-slot="api-key-row"]'))
const textButton = (text: string) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
    (element) => element.textContent?.trim() === text,
  )!
const rowTrigger = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
const menuItem = (text: string) =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find(
    (element) => element.textContent === text,
  )!
const alertDialog = () => document.querySelector('[role="alertdialog"]')
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const click = async (element: HTMLElement) => {
  await act(async () => element.click())
  await flush()
}
const waitFor = async <T,>(find: () => T | null | undefined) => {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = find()
    if (found) return found
    await flush()
  }
  throw new Error('Timed out waiting for element')
}
const openRowMenu = (label = 'Second key 的操作') =>
  act(async () => {
    const trigger = rowTrigger(label)
    trigger.focus()
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    )
  })
const requestAction = async (item: string, label?: string) => {
  await openRowMenu(label)
  await click(menuItem(item))
}
const labelled = <T extends HTMLElement = HTMLButtonElement>(label: string) =>
  document.querySelector<T>(`[aria-label="${label}"]`)!
const typeInto = (field: HTMLInputElement, value: string) =>
  act(async () => {
    const { set } = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!
    set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
const sleep = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
const SEARCH_DEBOUNCE_MS = 350
const toEnglish = () => act(async () => setProductLanguage('en-US'))

it('gives each key its own row identity even when keys share a tenant_id', () => {
  expect(rows().map((row) => row.textContent)).toEqual([
    expect.stringContaining('First key'),
    expect.stringContaining('Second key'),
  ])
  const messages = consoleError.mock.calls.map((args) => args.join(' '))
  expect(messages.filter((message) => message.includes('same key'))).toEqual([])
})

it('names the day a key was created on where it is read', async () => {
  vi.stubEnv('TZ', 'Asia/Shanghai')
  try {
    // Half past midnight on the second of January in Shanghai.
    mocks.getTokenList.mockResolvedValue([
      { ...apiKey('Night key', 'n'), create_date: '2026-01-01T16:30:00' },
      {
        ...apiKey('Offset key', 'o'),
        create_date: '2026-01-01T23:30:00+08:00',
        update_date: '2026-01-04T12:00:00Z',
      },
    ])
    await requestAction('删除')
    await click(textButton('确认删除'))
    const row = await waitFor(() =>
      rows().find((item) => item.textContent?.includes('Night key')),
    )
    expect(row.textContent).toContain('2026年1月2日')
    const offset = rows().find((item) =>
      item.textContent?.includes('Offset key'),
    )
    expect(offset?.textContent).toContain('2026年1月1日')
    expect(offset?.textContent).not.toContain('2026年1月4日')
  } finally {
    vi.unstubAllEnvs()
  }
})

it('confirms deletion in an alert dialog, cancels without deleting, and restores focus', async () => {
  await requestAction('删除')
  expect(alertDialog()?.textContent).toContain('Second key')
  expect(mocks.deleteToken).not.toHaveBeenCalled()
  await click(textButton('取消'))
  expect(alertDialog()).toBeNull()
  expect(document.activeElement).toBe(rowTrigger('Second key 的操作'))
  expect(mocks.deleteToken).not.toHaveBeenCalled()

  await requestAction('删除')
  await click(textButton('确认删除'))
  expect(mocks.deleteToken).toHaveBeenCalledExactlyOnceWith('token-second')
  expect(alertDialog()).toBeNull()
  expect(mocks.success).toHaveBeenCalledWith('API Key 已删除')
  await waitFor(() => mocks.getTokenList.mock.calls.length === 2)
})

it('keeps a failed deletion open for retry with safe global feedback', async () => {
  mocks.deleteToken.mockRejectedValueOnce(serverError())
  await requestAction('删除')
  await click(textButton('确认删除'))
  expect(alertDialog()).toBeTruthy()
  expect(mocks.notify).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ messageKey: 'common.errors.serverError' }),
  )
  await click(textButton('确认删除'))
  expect(mocks.deleteToken).toHaveBeenCalledTimes(2)
  expect(alertDialog()).toBeNull()
})

it('regenerates by creating the replacement before revoking the old token', async () => {
  await requestAction('重新生成')
  expect(alertDialog()?.textContent).toContain('Second key')
  expect(mocks.createToken).not.toHaveBeenCalled()
  await click(textButton('确认重新生成'))
  expect(mocks.createToken).toHaveBeenCalledExactlyOnceWith({
    name: 'Second key',
    description: null,
  })
  expect(mocks.deleteToken).toHaveBeenCalledExactlyOnceWith('token-second')
  expect(mocks.createToken.mock.invocationCallOrder[0]).toBeLessThan(
    mocks.deleteToken.mock.invocationCallOrder[0],
  )
  expect(alertDialog()).toBeNull()
  expect(mocks.success).toHaveBeenCalledWith('已生成新的 API Key，旧令牌已撤销')
})

it('leaves the existing key untouched when creating the replacement fails', async () => {
  mocks.createToken.mockRejectedValueOnce(serverError())
  await requestAction('重新生成')
  await click(textButton('确认重新生成'))
  expect(mocks.deleteToken).not.toHaveBeenCalled()
  expect(mocks.error).toHaveBeenCalledExactlyOnceWith(
    '重新生成失败，原 API Key 未受影响',
  )
  expect(mocks.notify).not.toHaveBeenCalled()
  expect(alertDialog()).toBeTruthy()
})

it('surfaces a partial regeneration and offers to retry revoking only the old token', async () => {
  mocks.deleteToken.mockRejectedValueOnce(serverError())
  await requestAction('重新生成')
  await click(textButton('确认重新生成'))
  // Closing prevents a second confirm from minting yet another key.
  expect(alertDialog()).toBeNull()
  expect(mocks.createToken).toHaveBeenCalledOnce()
  expect(mocks.notify).not.toHaveBeenCalled()
  expect(mocks.warning).toHaveBeenCalledOnce()
  const [message, options] = mocks.warning.mock.calls[0]
  expect(message).toBe('已生成新的 API Key，但旧令牌未能撤销，仍然有效')
  expect(JSON.stringify([message, options])).not.toMatch(/token-(second|new)/)
  await waitFor(() => mocks.getTokenList.mock.calls.length === 2)

  await act(async () => options.action.onClick())
  await flush()
  expect(mocks.deleteToken).toHaveBeenLastCalledWith('token-second')
  expect(mocks.deleteToken).toHaveBeenCalledTimes(2)
  expect(mocks.success).toHaveBeenCalledWith('旧令牌已撤销')
})

it('dismisses only the confirmation on Escape, keeping the list in place', async () => {
  await requestAction('删除')
  await act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  await flush()
  expect(alertDialog()).toBeNull()
  expect(rows()).toHaveLength(2)
  expect(document.activeElement).toBe(rowTrigger('Second key 的操作'))
  expect(mocks.deleteToken).not.toHaveBeenCalled()
})

it('renders the row actions and confirmation in English', async () => {
  await act(async () => setProductLanguage('en-US'))
  await openRowMenu('Actions for Second key')
  expect(menuItem('Regenerate')).toBeTruthy()
  await click(menuItem('Delete'))
  expect(alertDialog()?.textContent).toContain('Delete API key')
  expect(alertDialog()?.textContent).toContain('"Second key"')
  expect(textButton('Cancel')).toBeTruthy()
  await click(textButton('Delete key'))
  expect(mocks.success).toHaveBeenCalledWith('API key deleted')
})

it('renders the keys page in English without exposing full tokens', async () => {
  await toEnglish()
  const search = labelled<HTMLInputElement>('Search API keys')
  expect(search.placeholder).toBe('Search API keys...')
  for (const text of [
    'Keys',
    '2 API keys',
    'New API key',
    'What keys can do',
    'Every key can call all workspace APIs. Per-key scopes are not available.',
    "A key's name and description cannot be changed.",
    'Open API docs',
  ]) {
    expect(container.textContent).toContain(text)
  }
  expect(container.textContent).not.toMatch(/密钥|创建于/)
  expect(labelled('Copy token for Second key')).toBeTruthy()
  expect(container.querySelector('a[href="/settings/api/docs"]')).toBeTruthy()
  expect(document.body.innerHTML).not.toMatch(/token-(first|second)/)
})

it('shows a new key once after creating it, then forgets it', async () => {
  await toEnglish()
  await click(textButton('New API key'))
  const name = document.querySelector<HTMLInputElement>('#create-api-key-name')!
  await typeInto(name, 'Third key')
  await click(textButton('Create'))
  const reveal = await waitFor(() =>
    document.querySelector('[data-testid="revealed-key"]'),
  )
  expect(reveal.textContent).toBe('token-new')
  expect(document.body.textContent).toContain('Copy the key "Second key"')
  await click(textButton('Done'))
  expect(document.querySelector('[data-testid="revealed-key"]')).toBeNull()
  expect(document.body.innerHTML).not.toMatch(/token-new/)
})

it('tells an empty search apart from having no keys, in English', async () => {
  await toEnglish()
  const search = labelled<HTMLInputElement>('Search API keys')
  await typeInto(search, 'nothing matches')
  await sleep(SEARCH_DEBOUNCE_MS)
  expect(container.textContent).toContain('No API keys match your search.')
  expect(container.textContent).not.toContain('create your first key')

  await typeInto(search, '')
  await sleep(SEARCH_DEBOUNCE_MS)
  await waitFor(() => rows()[0])
  // Deleting refetches the list; the server now has no keys left.
  mocks.getTokenList.mockResolvedValue([])
  await requestAction('Delete', 'Actions for Second key')
  await click(textButton('Delete key'))
  const empty = await waitFor(() =>
    document.body.textContent?.includes('No API keys yet') ? document : null,
  )
  expect(empty.body.textContent).toContain(
    'Select "New API key" to create your first key.',
  )
  expect(empty.body.textContent).not.toContain('0 API keys')
  expect(labelled('Search API keys')).toBeNull()
})

it('shows a fixed English error when creating a key fails, never the raw API error', async () => {
  await toEnglish()
  mocks.createToken.mockRejectedValueOnce(
    new APIError(500, 'SERVER_ERROR', 'raw backend detail'),
  )
  await click(textButton('New API key'))
  const name = document.querySelector<HTMLInputElement>('#create-api-key-name')!
  const form = name.closest('form')!
  expect(form.closest('dialog')!.textContent).toContain('Create API key')
  expect(name.placeholder).toBe('Enter a name for the API key')
  expect(form.textContent).toContain('Description')

  await typeInto(name, 'Third key')
  await click(textButton('Create'))
  expect(mocks.createToken).toHaveBeenCalledExactlyOnceWith({
    name: 'Third key',
    description: null,
  })
  const alert = await waitFor(() => form.querySelector('[role="alert"]'))
  expect(alert.textContent).toBe(
    'Could not create the API key. Try again later.',
  )
  expect(name.getAttribute('aria-describedby')).toBe(alert.id)
  expect(document.body.textContent).not.toContain('raw backend detail')

  await click(textButton('Create'))
  expect(mocks.createToken).toHaveBeenCalledTimes(2)
  expect(document.querySelector('#create-api-key-name')).toBeNull()
  await waitFor(() => mocks.getTokenList.mock.calls.length === 2)
})

it('checks Langfuse explicitly, retains failed form edits, then reads the verified project without reusing keys', async () => {
  await toEnglish()
  const get = vi
    .spyOn(langfuseAPI, 'get')
    .mockResolvedValueOnce({ status: 'empty' })
    .mockResolvedValue({
      status: 'connected',
      host: 'https://example.test',
      tenant_id: 't',
      project_id: 'project',
      project_name: 'Traces',
    })
  const save = vi
    .spyOn(langfuseAPI, 'save')
    .mockRejectedValueOnce(serverError())
    .mockResolvedValue({ host: 'https://example.test', tenant_id: 't' })
  expect(get).not.toHaveBeenCalled()
  await click(textButton('Check connection'))
  await click(await waitFor(() => textButton('Connect Langfuse')))
  const field = (name: string) =>
    document.querySelector<HTMLInputElement>(`dialog input[name="${name}"]`)!
  const submit = () =>
    document.querySelector<HTMLButtonElement>('dialog button[type="submit"]')!
  await typeInto(field('host'), 'https://example.test')
  await typeInto(field('public_key'), 'public-fixture')
  await typeInto(field('secret_key'), 'secret-fixture')
  await click(submit())
  expect(document.querySelector('dialog [role=alert]')?.textContent).toContain(
    'Could not save',
  )
  expect(document.body.textContent).not.toContain('token-second')
  expect(field('secret_key').value).toBe('secret-fixture')
  await click(submit())
  await waitFor(() => container.textContent?.includes('Traces'))
  expect(save).toHaveBeenLastCalledWith(
    {
      host: 'https://example.test',
      public_key: 'public-fixture',
      secret_key: 'secret-fixture',
    },
    false,
  )
  await click(textButton('Replace keys'))
  expect(field('secret_key').value).toBe('')
  expect(field('public_key').value).toBe('')
  expect(field('host').value).toBe('https://example.test')
})

async function openDisconnect() {
  await toEnglish()
  const get = vi
    .spyOn(langfuseAPI, 'get')
    .mockResolvedValueOnce({
      status: 'connected',
      tenant_id: 't',
      project_id: 'project',
      host: 'https://example.test',
      project_name: 'Previous traces',
    })
    .mockResolvedValue({ status: 'empty' })
  await click(textButton('Check connection'))
  await click(await waitFor(() => textButton('Disconnect')))
  const confirm = () =>
    Array.from(alertDialog()!.querySelectorAll('button')).find(
      (button) => button.textContent === 'Disconnect',
    )!
  return { get, confirm }
}

it.each([true, false])(
  'refreshes after DELETE returned %s and distinguishes an existing disconnect',
  async (deleted) => {
    const remove = vi
      .spyOn(langfuseAPI, 'remove')
      .mockRejectedValueOnce(serverError())
      .mockResolvedValue(deleted)
    const { get, confirm } = await openDisconnect()
    await click(confirm())
    expect(alertDialog()?.textContent).toContain('Could not disconnect')
    expect(get).toHaveBeenCalledOnce()
    await act(async () => {
      const button = confirm()
      button.click()
      button.click()
    })
    await waitFor(() => textButton('Connect Langfuse'))
    expect(alertDialog()).toBeNull()
    expect(textButton('Disconnect')).toBeUndefined()
    expect(container.textContent).toContain(
      deleted ? 'No Langfuse connection' : 'Langfuse was already disconnected',
    )
    expect(container.textContent).not.toContain('Previous traces')
    expect(get).toHaveBeenCalledTimes(2)
    expect(remove).toHaveBeenCalledTimes(2)
  },
)

it('drops an old project and refuses a late disconnect result after a tenant switch', async () => {
  const original = useAuthStore.getState().user
  let finish!: (result: boolean) => void
  vi.spyOn(langfuseAPI, 'remove').mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  const { get, confirm } = await openDisconnect()
  try {
    await click(confirm())
    await act(async () =>
      useAuthStore.setState({
        user: { ...original, id: 'owner', tenant_id: 'other' } as NonNullable<
          typeof original
        >,
      }),
    )
    expect(alertDialog()).toBeNull()
    await act(async () => finish(false))
    expect(get).toHaveBeenCalledOnce()
    expect(container.textContent).not.toContain('Previous traces')
    expect(container.textContent).not.toContain('already disconnected')
    expect(textButton('Check connection')).toBeTruthy()
  } finally {
    await act(async () => useAuthStore.setState({ user: original }))
  }
})
