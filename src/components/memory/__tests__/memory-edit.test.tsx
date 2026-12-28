import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import { memoryAPI } from '@/api/memory'
import { memoryRevisionKeys } from '@/hooks/use-memory-revisions'
import { MemoryMessageInspector } from '../memory-message-inspector'
import type { MemoryMessage } from '@/types/memory'
import type {
  MemoryEntry,
  MemoryOperation,
  MemoryRevision,
  MemoryRevisionCommand,
} from '@/types/memory-revisions'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

let host: HTMLDivElement, root: Root, client: QueryClient
let router: ReturnType<typeof createMemoryRouter>
let revisions: MemoryRevision[]
let sent: MemoryRevisionCommand[]
const onClose = vi.fn()

const revision = (number: number, content: string): MemoryRevision => ({
  revision: number,
  parent_revision: number > 1 ? number - 1 : null,
  message_id: '11',
  content,
  content_sha256: String(number).repeat(64),
  origin: number > 1 ? 'manual' : 'generated_adoption',
  assessment: {},
  redacted: false,
  sources: [],
})
const entry = (): MemoryEntry => ({
  entry_id: 'entry-a',
  memory_id: 'bank',
  legacy_message_id: '11',
  current_message_id: '11',
  current_revision: revisions.at(-1)!.revision,
  generation: 1,
  state: 'active',
  current: revisions.at(-1)!,
})
const operation = (id: string, ready: boolean): MemoryOperation => ({
  operation_id: id,
  kind: 'revise',
  status: ready ? 'ready' : 'accepted',
  index_sync_status: ready ? 'ready' : 'pending',
  retryable: !ready,
})
/** The service: refuses a version that is no longer the current one. */
const commit = (command: MemoryRevisionCommand) => {
  if (command.expected_revision !== revisions.at(-1)!.revision)
    throw new APIError(409, 'expected_revision_mismatch', 'Untrusted detail')
  if (command.dry_run)
    return {
      dry_run: true as const,
      entry_id: 'entry-a',
      expected_revision: command.expected_revision,
      current_revision: command.expected_revision,
      content: command.content!,
      content_sha256: 'f'.repeat(64),
      estimated_tokens: 3,
      source_checks: [],
      diff: { old_text: '', new_text: command.content! },
    }
  revisions = [
    ...revisions,
    revision(command.expected_revision + 1, command.content!),
  ]
  return operation(command.operation_id, true)
}

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  revisions = [revision(1, 'Likes black tea'), revision(2, 'Likes green tea')]
  sent = []
  onClose.mockReset()
  vi.spyOn(memoryAPI.message, 'getContent').mockResolvedValue({
    content: 'Likes green tea',
  } as Awaited<ReturnType<typeof memoryAPI.message.getContent>>)
  vi.spyOn(memoryAPI.revision, 'capabilities').mockResolvedValue({
    revisions: {
      supported: true,
      managed: true,
      activation_scope: 'memory_bank',
      ordinary_writes_after_activation: true,
      managed_delete_supported: true,
      max_content_bytes: 65535,
      max_content_tokens: 8192,
    },
  })
  vi.spyOn(memoryAPI.revision, 'findEntry').mockImplementation(async () =>
    entry(),
  )
  vi.spyOn(memoryAPI.revision, 'history').mockImplementation(async () => ({
    revisions: [...revisions].reverse(),
    next_cursor: null,
  }))
  vi.spyOn(memoryAPI.revision, 'operation').mockImplementation(
    async (_bank, id) => operation(id, true),
  )
  vi.spyOn(memoryAPI.revision, 'revise').mockImplementation(
    async (_bank, _entry, command) => {
      sent.push(command)
      return commit(command)
    },
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  vi.restoreAllMocks()
})

const field = () =>
  document.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="memory.edit.content"]',
  )!
const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent === name,
  )
const click = (name: string) => act(async () => button(name)!.click())
const enter = (
  value: string,
  input: HTMLTextAreaElement | HTMLInputElement = field(),
) => {
  const prototype = Object.getPrototypeOf(input) as object
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
const type = (value: string) => act(async () => enter(value))
/** A field of the step-by-step editor, which is unfolded first. */
const typeStep = async (id: string, value: string) => {
  const step = () => document.querySelector<HTMLTextAreaElement>(`#${id}`)
  if (!step()) await click('memory.revisions.stepwise')
  await act(async () => enter(value, step()!))
}
const questions = () =>
  document.querySelectorAll('[role="alertdialog"][data-open]').length
const see = (text: string) =>
  vi.waitFor(() => expect(document.body.textContent).toContain(text))

async function open() {
  const message = {
    message_id: 11,
    message_type: 'semantic',
    session_id: 's',
    status: true,
    content: 'Likes green tea',
  } as MemoryMessage
  router = createMemoryRouter(
    [
      { path: '/memory', element: <p>memory-list</p> },
      {
        path: '/memory/bank',
        element: (
          <MemoryMessageInspector
            memoryId="bank"
            message={message}
            onClose={onClose}
          />
        ),
      },
    ],
    { initialEntries: ['/memory', '/memory/bank'] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  await vi.waitFor(() => expect(field()?.value).toBe('Likes green tea'))
}
/** Somebody else saves, and the entry is read again: a reconnect, a refresh. */
const replacedBySomebody = async (content: string) => {
  revisions = [...revisions, revision(revisions.length + 1, content)]
  await act(async () =>
    client.invalidateQueries({ queryKey: memoryRevisionKeys.bank('bank') }),
  )
}
const conflict = () =>
  [...document.querySelectorAll('[role="alert"]')].find(
    (item) => item.textContent === 'memory.edit.conflict',
  )

it('changes a memory in place: checked first, then committed against the version that was read', async () => {
  await open()
  expect(button('common.save')).toBeUndefined()
  await type('Likes oolong')
  expect(sent).toHaveLength(0)
  await click('common.save')
  await see('memory.edit.saved')
  expect(sent.map((item) => item.dry_run)).toEqual([true, false])
  for (const item of sent)
    expect(item).toMatchObject({
      expected_revision: 2,
      content: 'Likes oolong',
      reason: 'memory.edit.reason',
    })
  expect(new Set(sent.map((item) => item.operation_id)).size).toBe(2)

  await click('memory.edit.undo')
  await see('memory.edit.undone')
  expect(sent.at(-1)).toMatchObject({
    dry_run: false,
    expected_revision: 3,
    content: 'Likes green tea',
  })
  expect(field().value).toBe('Likes green tea')
  expect(revisions).toHaveLength(4)
})

it('never overwrites a change made elsewhere, and keeps what was typed', async () => {
  await open()
  await type('Likes oolong')
  revisions = [...revisions, revision(3, 'Likes white tea')]
  await click('common.save')
  await see('memory.edit.conflict')
  await see('Likes white tea')
  expect(sent.map((item) => item.dry_run)).toEqual([true])
  expect(field().value).toBe('Likes oolong')
  expect(document.body.textContent).not.toContain('Untrusted detail')
  await click('common.save')
  await see('memory.edit.saved')
  expect(sent.at(-1)).toMatchObject({ dry_run: false, expected_revision: 3 })
})

it('shows a change made elsewhere as soon as it is read, before anything is saved over it', async () => {
  await open()
  await type('Likes oolong')
  expect(conflict()).toBeUndefined()
  await replacedBySomebody('Likes white tea')
  await vi.waitFor(() => expect(conflict()).toBeDefined())
  expect(conflict()!.parentElement!.textContent).toContain('Likes white tea')
  expect(field().value).toBe('Likes oolong')
  expect(sent).toEqual([])

  // It stays while typing goes on, and what is on screen is what is replaced.
  await type('Likes oolong best')
  expect(conflict()).toBeDefined()
  await click('common.save')
  await see('memory.edit.saved')
  expect(sent.at(-1)).toMatchObject({ dry_run: false, expected_revision: 3 })
  expect(conflict()).toBeUndefined()
})

it('shows it too when it is read after a save that got nowhere', async () => {
  await open()
  await type('Likes oolong')
  revisions = [...revisions, revision(3, 'Likes white tea')]
  vi.mocked(memoryAPI.revision.revise).mockRejectedValueOnce(
    new TypeError('network'),
  )
  await click('common.save')
  await see('memory.edit.failed')
  await vi.waitFor(() => expect(conflict()).toBeDefined())
  expect(conflict()!.parentElement!.textContent).toContain('Likes white tea')
})

it('forgets a change made elsewhere that is taken back, or given up to', async () => {
  await open()
  await type('Likes oolong')
  await replacedBySomebody('Likes white tea')
  await vi.waitFor(() => expect(conflict()).toBeDefined())
  await replacedBySomebody('Likes green tea')
  await vi.waitFor(() => expect(conflict()).toBeUndefined())

  await replacedBySomebody('Likes water')
  await vi.waitFor(() => expect(conflict()).toBeDefined())
  await click('common.cancel')
  expect(field().value).toBe('Likes water')
  await type('Likes still water')
  expect(conflict()).toBeUndefined()
})

it('offers no undo once somebody else has replaced the change', async () => {
  await open()
  await type('Likes oolong')
  await click('common.save')
  await see('memory.edit.saved')
  expect(button('memory.edit.undo')).toBeDefined()
  await replacedBySomebody('Likes white tea')
  await vi.waitFor(() => expect(field().value).toBe('Likes white tea'))
  expect(button('memory.edit.undo')).toBeUndefined()
  expect(document.body.textContent).not.toContain('memory.edit.saved')
})

it('does not call a refused text a change made elsewhere', async () => {
  vi.mocked(memoryAPI.revision.revise).mockImplementation(
    async (_bank, _entry, command) => {
      sent.push(command)
      throw new APIError(422, 'content_too_large', 'Untrusted detail')
    },
  )
  await open()
  await type('Likes oolong')
  await click('common.save')
  await see('memory.edit.failed')
  expect(sent.map((item) => item.dry_run)).toEqual([true])
  expect(document.body.textContent).not.toContain('memory.edit.conflict')
  expect(field().value).toBe('Likes oolong')
})

it('sends nothing twice when the answer to a commit is lost, and follows that operation', async () => {
  vi.mocked(memoryAPI.revision.revise).mockImplementation(
    async (_bank, _entry, command) => {
      sent.push(command)
      if (command.dry_run) return commit(command)
      throw new TypeError('network')
    },
  )
  vi.mocked(memoryAPI.revision.operation).mockImplementation(
    async (_bank, id) => operation(id, false),
  )
  const reconcile = vi.spyOn(memoryAPI.revision, 'reconcile')
  await open()
  await type('Likes oolong')
  await click('common.save')
  await see('memory.edit.waiting')
  await see('memory.revisions.pending')
  expect(field().readOnly).toBe(true)
  expect(button('common.save')).toBeUndefined()
  expect(sent.filter((item) => !item.dry_run)).toHaveLength(1)
  expect(memoryAPI.revision.operation).toHaveBeenCalledWith(
    'bank',
    sent.at(-1)!.operation_id,
    expect.anything(),
  )
  expect(reconcile).not.toHaveBeenCalled()
})

it('saves with Ctrl+Enter, but not while an input method is composing', async () => {
  await open()
  await type('Likes oolong')
  const press = (isComposing: boolean) =>
    act(async () => {
      field().dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
          isComposing,
        }),
      )
    })
  await press(true)
  expect(sent).toHaveLength(0)
  await press(false)
  await see('memory.edit.saved')
  expect(sent).toHaveLength(2)
})

it('waits for a click before the text takes the keyboard', async () => {
  await open()
  await act(async () => root.unmount())
  root = createRoot(host)
  // Read before, the text is there from the start.
  await open()
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('role')).toBe('dialog'),
  )
})

it('asks before it closes on unsaved text', async () => {
  await open()
  await type('Likes oolong')
  await click('common.close')
  await see('memory.edit.discardTitle')
  expect(onClose).not.toHaveBeenCalled()
  await click('memory.edit.discard')
  expect(onClose).toHaveBeenCalledOnce()
})

it('asks however soon after the last letter it is closed or left', async () => {
  await open()
  await act(async () => {
    enter('Likes oolong')
    button('common.close')!.click()
  })
  await see('memory.edit.discardTitle')
  expect(onClose).not.toHaveBeenCalled()
  await click('memory.edit.discard')
  expect(onClose).toHaveBeenCalledOnce()

  await click('common.cancel')
  await act(async () => {
    enter('Likes water')
    void router.navigate(-1)
  })
  expect(router.state.location.pathname).toBe('/memory/bank')
})

it('shows a change made elsewhere before Ctrl+Enter saves over it unseen', async () => {
  await open()
  await type('Likes oolong')
  await replacedBySomebody('Likes white tea')
  await vi.waitFor(() => expect(conflict()).toBeDefined())
  const save = () =>
    act(async () => {
      field().dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          ctrlKey: true,
          bubbles: true,
        }),
      )
    })
  // Below a long text, further down than the window shows.
  const place = vi.spyOn(conflict()!, 'getBoundingClientRect')
  place.mockReturnValue(new DOMRect(0, 2000, 300, 20))
  const reveal = vi.fn()
  conflict()!.scrollIntoView = reveal
  await save()
  expect(reveal).toHaveBeenCalledOnce()
  expect(sent).toEqual([])

  place.mockReturnValue(new DOMRect(0, 300, 300, 20))
  await save()
  await see('memory.edit.saved')
  expect(sent.at(-1)).toMatchObject({ dry_run: false, expected_revision: 3 })
})

it('asks before going back, or anywhere else, leaves unsaved text', async () => {
  await open()
  await type('Likes oolong')
  await act(async () => void (await router.navigate(-1)))
  await see('memory.edit.discardTitle')
  expect(router.state.location.pathname).toBe('/memory/bank')
  await click('memory.edit.keepEditing')
  expect(field().value).toBe('Likes oolong')
  expect(document.querySelector('[role="alertdialog"][data-open]')).toBeNull()

  await act(async () => void (await router.navigate('/memory')))
  await see('memory.edit.discardTitle')
  await click('memory.edit.discard')
  expect(router.state.location.pathname).toBe('/memory')
  expect(onClose).not.toHaveBeenCalled()
})

it('lets go of a memory that was only read', async () => {
  await open()
  await act(async () => void (await router.navigate(-1)))
  expect(router.state.location.pathname).toBe('/memory')
})

it('brings an earlier version back as a new one', async () => {
  await open()
  await vi.waitFor(() =>
    expect(button('memory.revisions.restore')).toBeDefined(),
  )
  expect(
    [...document.querySelectorAll('button')].filter(
      (item) => item.textContent === 'memory.revisions.restore',
    ),
  ).toHaveLength(1)
  await click('memory.revisions.restore')
  await see('memory.edit.restored')
  expect(sent.at(-1)).toMatchObject({
    dry_run: false,
    expected_revision: 2,
    content: 'Likes black tea',
  })
  expect(revisions.map((item) => item.revision)).toEqual([1, 2, 3])
  expect(field().value).toBe('Likes black tea')
})

it('asks before an earlier version replaces what is being typed', async () => {
  await open()
  await vi.waitFor(() =>
    expect(button('memory.revisions.restore')).toBeDefined(),
  )
  await type('Likes oolong')
  await click('memory.revisions.restore')
  await see('memory.edit.replaceTitle')
  expect(sent).toEqual([])
  await click('memory.edit.keepEditing')
  expect(field().value).toBe('Likes oolong')

  // Somebody else was faster: the service refuses, and the text stays.
  revisions = [...revisions, revision(3, 'Likes water')]
  await click('memory.revisions.restore')
  await click('memory.edit.replace')
  await see('memory.edit.conflictLikes water')
  expect(field().value).toBe('Likes oolong')

  await click('memory.revisions.restore')
  await click('memory.edit.replace')
  await see('memory.edit.restored')
  expect(field().value).toBe(sent.at(-1)!.content)
  expect(revisions).toHaveLength(4)
})

it.each(['revision-content', 'revision-reason'])(
  'asks before what was typed step by step is lost: %s',
  async (id) => {
    await open()
    await typeStep(id, 'Likes oolong')
    await click('common.close')
    await see('memory.edit.discardTitle')
    expect(questions()).toBe(1)
    expect(onClose).not.toHaveBeenCalled()
    await click('memory.edit.keepEditing')
    expect(document.querySelector<HTMLInputElement>(`#${id}`)!.value).toBe(
      'Likes oolong',
    )

    await act(async () => void (await router.navigate(-1)))
    expect(questions()).toBe(1)
    expect(router.state.location.pathname).toBe('/memory/bank')
    await click('memory.edit.discard')
    expect(router.state.location.pathname).toBe('/memory')
  },
)

it('asks once for both editors, and not about a text that was put back or sent', async () => {
  await open()
  await type('Likes water')
  await typeStep('revision-content', 'Likes oolong')
  await click('common.close')
  await see('memory.edit.discardTitle')
  expect(questions()).toBe(1)
  await click('memory.edit.keepEditing')
  await click('common.cancel')
  await click('common.close')
  expect(questions()).toBe(1)
  expect(onClose).not.toHaveBeenCalled()
  await click('memory.edit.keepEditing')
  await typeStep('revision-content', 'Likes green tea')
  await click('common.close')
  expect(onClose).toHaveBeenCalledOnce()
  expect(questions()).toBe(0)

  await typeStep('revision-content', 'Likes oolong')
  await typeStep('revision-reason', 'Asked again')
  await click('memory.revisions.preview')
  await click('memory.revisions.submit')
  expect(sent.at(-1)).toMatchObject({ dry_run: false, content: 'Likes oolong' })
  await click('common.close')
  expect(onClose).toHaveBeenCalledTimes(2)
  expect(questions()).toBe(0)
})

it('keeps a step that is being typed when reading the memory again fails', async () => {
  await open()
  await typeStep('revision-content', 'Likes oolong')
  const offline = new APIError(0, 'NETWORK', 'Untrusted detail')
  vi.mocked(memoryAPI.revision.capabilities).mockRejectedValue(offline)
  vi.mocked(memoryAPI.revision.findEntry).mockRejectedValue(offline)
  await act(async () => {
    await client.refetchQueries({ queryKey: memoryRevisionKeys.bank('bank') })
    await new Promise((drawn) => setTimeout(drawn))
  })
  expect(
    document.querySelector<HTMLTextAreaElement>('#revision-content')?.value,
  ).toBe('Likes oolong')
  await click('common.close')
  expect(questions()).toBe(1)
})

it('lets a step that was put back follow the text saved above it', async () => {
  await open()
  await typeStep('revision-content', 'Likes oolong')
  await typeStep('revision-content', 'Likes green tea')
  await type('Likes water')
  await click('common.save')
  await see('memory.edit.saved')
  expect(
    document.querySelector<HTMLTextAreaElement>('#revision-content')!.value,
  ).toBe('Likes water')
  await click('common.close')
  expect(questions()).toBe(0)
  expect(onClose).toHaveBeenCalledOnce()
})
