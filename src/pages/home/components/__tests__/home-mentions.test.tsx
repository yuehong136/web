import { act, useEffect, useMemo, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { stubChatDOM } from '@/components/chat/__tests__/chat-dom'
import { DocumentScopeContext } from '@/lib/chat/document-scope'
import { setProductLanguage } from '@/locales/i18n'
import { useHomeStore } from '@/stores/home'
import type { DialogApp, Document } from '@/types/api'
import { HomeComposer } from '../home-composer'

// With an app that searches datasets, an @ names a document, another app or a
// connector from one list.

const queries = vi.hoisted(() => ({ connectors: vi.fn(), apps: vi.fn() }))
vi.mock('@/hooks/use-mcp-request', () => ({
  useFetchMCPServers: queries.connectors,
}))
vi.mock('@/hooks/use-dialog-apps', () => ({
  useDialogApps: queries.apps,
  useDialogAppById: () => ({}),
}))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({
    reference: 'default',
    isPending: false,
    isError: false,
  }),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: {}, isLoading: false, isPending: false }),
}))
vi.mock('@/components/chat/ChatModelSelector', () => ({
  ChatModelSelector: () => null,
}))

const apps = [
  { id: 'contracts', name: 'Contract helper', status: '1', kb_ids: ['kb'] },
  { id: 'prices', name: 'Price helper', status: '1', kb_ids: ['kb'] },
  { id: 'archived', name: 'Archived', status: '0' },
] as DialogApp[]
const servers = [{ id: 'crm', name: 'CRM', server_type: 'sse' }]
const documents = ['Agreement', 'Amendment', 'Annex', 'Price sheet'].map(
  (name, index) =>
    ({
      id: name,
      name: `${name}.pdf`,
      kb_id: 'kb',
      status: '1',
      run: '3',
      chunk_num: 3,
      create_time: 9 - index,
    }) as Document,
)

let host: HTMLDivElement
let root: Root
let client: QueryClient
const onScope = vi.fn<(docIds: readonly string[]) => void>()

function Home({ locked }: { locked: boolean }) {
  const [value, onChange] = useState('')
  const [docIds, setDocIds] = useState<readonly string[]>([])
  useEffect(() => onScope(docIds), [docIds])
  const hasApp = useHomeStore((state) => state.selectedAppIds.length > 0)
  const scope = useMemo(
    () => (hasApp ? { datasetIds: ['kb'], docIds, setDocIds } : null),
    [hasApp, docIds],
  )
  return (
    <DocumentScopeContext value={scope}>
      <HomeComposer
        value={value}
        onChange={onChange}
        onSend={() => undefined}
        onQueue={() => undefined}
        request={
          locked
            ? { phase: 'running', stop: () => undefined }
            : { phase: 'idle' }
        }
        placement="welcome"
      />
    </DocumentScopeContext>
  )
}

const settle = () =>
  act(async () => {
    await vi.dynamicImportSettled()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const show = async (locked = false) => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/home']}>
          <Home locked={locked} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await settle()
}
const draft = () => host.querySelector('textarea')!
const popup = () =>
  document.querySelector<HTMLElement>('[role=dialog]:has([data-command])')
const type = async (
  field: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) => {
  await act(async () => {
    field.focus()
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(field),
      'value',
    )!.set!.call(field, value)
    field.setSelectionRange(value.length, value.length)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await settle()
}
const mention = async (search = '') => {
  await type(draft(), 'Compare ')
  await type(draft(), 'Compare @')
  const input = popup()!.querySelector('input')!
  if (search) await type(input, search)
  await vi.waitFor(async () => {
    await settle()
    expect(popup()!.querySelector('[data-slot="spinner"]')).toBeNull()
    expect(popup()!.querySelector('[role=option]')).not.toBeNull()
  })
  return input
}
/** Each heading with the names under it. */
const listed = () =>
  [...popup()!.querySelectorAll('[role=group]')].map((group) => [
    group.querySelector('[data-command-heading]')?.textContent,
    ...[...group.querySelectorAll('[role=option] [title]')].map(
      (name) => name.textContent,
    ),
  ])
const pick = async (name: string) => {
  const row = [...popup()!.querySelectorAll<HTMLElement>('[role=option]')].find(
    (option) => option.textContent?.includes(name),
  )!
  await act(async () => row.click())
  await settle()
}

beforeEach(async () => {
  stubChatDOM()
  onScope.mockClear()
  await setProductLanguage('en-US')
  queries.connectors.mockReturnValue({ data: { mcp_servers: servers } })
  queries.apps.mockReturnValue({ data: apps })
  vi.spyOn(knowledgeAPI.document, 'list').mockImplementation(
    async ({ keywords = '' }) => {
      const docs = documents.filter(({ name }) =>
        name.toLowerCase().includes(keywords.toLowerCase()),
      )
      return { docs, total: docs.length }
    },
  )
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  useHomeStore.getState().reset()
  useHomeStore.getState().selectApp(apps[0])
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  useHomeStore.getState().reset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('lists the first documents, apps and connectors, and says there are more', async () => {
  await show()
  await mention()
  expect(listed()).toEqual([
    ['Documents', 'Agreement.pdf', 'Amendment.pdf', 'Annex.pdf'],
    ['Apps', 'Contract helper', 'Price helper'],
    ['Connectors', 'CRM'],
  ])
  expect(popup()!.textContent).toContain('Shows the first 3 of each')
  expect(popup()!.querySelector('[aria-selected=true]')?.textContent).toContain(
    'Contract helper',
  )
  await pick('Amendment.pdf')
  expect(popup()).toBeNull()
  expect(onScope).toHaveBeenLastCalledWith(['Amendment'])
  expect(draft().value).toBe('Compare ')
  expect(document.activeElement).toBe(draft())
})

it('finds one name across all three and switches the app', async () => {
  await show()
  await mention('price')
  expect(listed()).toEqual([
    ['Documents', 'Price sheet.pdf'],
    ['Apps', 'Price helper'],
  ])
  await pick('Price helper')
  expect(popup()).toBeNull()
  expect(useHomeStore.getState().selectedAppIds).toEqual(['prices'])
  expect(draft().value).toBe('Compare ')
  expect(document.activeElement).toBe(draft())
})

it('keeps the draft and the focus when a connector takes the place of the app', async () => {
  await show()
  const input = await mention('crm')
  await act(async () =>
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    ),
  )
  await settle()
  expect(useHomeStore.getState()).toMatchObject({
    selectedAppIds: [],
    selectedMCPIds: ['crm'],
  })
  expect(popup()).toBeNull()
  expect(draft().value).toBe('Compare ')
  expect(document.activeElement).toBe(draft())
})

it('says what could not be loaded and still offers the rest', async () => {
  queries.apps.mockReturnValue({ data: [], isError: true })
  vi.mocked(knowledgeAPI.document.list).mockRejectedValue(new Error('Offline'))
  await show()
  await mention()
  await vi.waitFor(async () => {
    await settle()
    expect(popup()!.textContent).toContain('Try again')
  })
  expect(listed()).toEqual([
    ['Apps', expect.stringMatching(/app/i)],
    ['Connectors', 'CRM'],
  ])
  expect(
    popup()!.querySelector('[role=option]')!.getAttribute('aria-disabled'),
  ).toBe('true')
})

it('names documents only from the button, and while an answer runs', async () => {
  await show()
  await act(async () =>
    host.querySelector<HTMLElement>('[aria-label="Documents"]')!.click(),
  )
  await settle()
  expect(popup()!.textContent).not.toContain('CRM')
  expect(popup()!.querySelectorAll('[role=option]')).toHaveLength(4)
  await show(true)
  await mention()
  expect(popup()!.querySelectorAll('[role=option]')).toHaveLength(4)
  expect(popup()!.textContent).not.toContain('CRM')
})
