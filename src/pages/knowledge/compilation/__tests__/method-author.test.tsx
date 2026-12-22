import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, expect, it, afterEach, beforeEach } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { useAuthStore } from '@/stores/auth'
import { APIError } from '@/api/client'
import { compiledDesk, compiledMethods } from '@/api/compiled-methods'
import {
  id,
  origin,
  active,
  desk,
  proof,
  citation,
} from '@/api/__tests__/helpers/compiled-desk'
import type { UserInfo } from '@/types/api'
import { LinkedMethod } from '../method-author'
import { fromRecord, ready } from '../method-model'

let host: HTMLDivElement,
  root: Root,
  dialog: ReturnType<typeof stubNativeDialog>,
  client: QueryClient
const trial = {
  ...active,
  pin: null,
  version: null,
  version_id: null,
  draft: { ...active.draft, title: 'unpublished draft' },
}
const pending = compiledDesk.parse({ ...desk, trial })
const get = (s: string) =>
  document.querySelector<HTMLElement>('dialog[open] ' + s)
const content = () => get('.km-body')?.textContent ?? ''
async function wait(check: () => boolean) {
  const end = Date.now() + 2500
  while (!check() && Date.now() < end)
    await act(async () => new Promise<void>((r) => setTimeout(r, 10)))
  expect(check()).toBe(true)
}
async function open(version?: string) {
  const path = '?method=' + origin.node + (version ? '&version=' + version : '')
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <LinkedMethod dataset={origin.dataset} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await wait(() => !!get('.km-body, [role=alert]'))
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  host = document.createElement('div')
  document.body.appendChild(host)
  dialog = stubNativeDialog()
  root = createRoot(host)
  client = new QueryClient()
  useAuthStore.setState({
    user: { id: 'reader', tenant_id: 'private' } as UserInfo,
  })
  vi.spyOn(compiledMethods, 'get').mockResolvedValue(pending)
  vi.spyOn(compiledMethods, 'save').mockResolvedValue(compiledDesk.parse(desk))
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  dialog.restore()
  host.remove()
  useAuthStore.setState({ user: null })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('pins proof to the linked release even with a newer private trial and clears it after revocation', async () => {
  await open(active.version_id)
  expect(content()).toContain(citation.excerpt)
  expect(content()).not.toContain(trial.draft.title)
  expect(get('[role=checkbox]')).toBeNull()
  vi.mocked(compiledMethods.get).mockRejectedValue(
    new APIError(404, 'denied', 'no access'),
  )
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['compiled-method'] })
  })
  await wait(() => !!get('[role=alert]'))
  expect(content()).toBe('')
  expect(document.body.textContent).not.toContain(citation.excerpt)
})
it('does not substitute another release, and only enters management on request', async () => {
  await open(id('f'))
  expect(get('[role=alert]')).not.toBeNull()
  expect(content()).toBe('')
  await act(async () => get('footer button:last-child')!.click())
  await wait(() => content().includes(trial.draft.title))
  expect(compiledMethods.save).not.toHaveBeenCalled()
})
it('requires approval of this exact trial before a private publish', async () => {
  await open()
  const publish = () =>
    get('.km-actions button:last-child') as HTMLButtonElement
  expect(publish().disabled).toBe(true)
  await act(async () => get('[role=checkbox]')!.click())
  await wait(() => !publish().disabled)
  await act(async () => publish().click())
  await wait(() => !get('[role=checkbox]'))
  expect(compiledMethods.save).toHaveBeenCalledWith(origin, {
    action: 'publish',
    head: desk.head,
    trial: proof,
    confirmed: true,
  })
})
it('invalidates an approval on edit and refuses stale evidence', async () => {
  await open()
  await act(async () => get('[role=checkbox]')!.click())
  await act(async () => get('.km-tabs button')!.click())
  await wait(() => !!get('input'))
  const field = get('.km-body input') as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, 'edited')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(
    (get('.km-tabs button:last-child') as HTMLButtonElement).disabled,
  ).toBe(true)
  expect(compiledMethods.save).not.toHaveBeenCalled()
  const stale = fromRecord({
    ...active,
    status: 'outdated',
    pin: null,
    changed: [0],
  })
  expect(stale.checks[0].citation).toBeUndefined()
  expect(ready(stale).success).toBe(false)
})
