import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, expect, it, afterEach, beforeEach } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { useAuthStore } from '@/stores/auth'
import { APIError } from '@/api/client'
import { skillUse } from '@/api/skill-use'
import type { MethodRequest } from '@/api/skill-use-contract'
import type { UserInfo } from '@/types/api'
import { Flight } from '../method-readable'
import { MethodPicker } from '../method-picker'

let host: HTMLDivElement,
  root: Root,
  dialog: ReturnType<typeof stubNativeDialog>,
  client: QueryClient
const address = {
  provider: 'assets' as const,
  space_id: 'a'.repeat(32),
  skill_id: 'b'.repeat(32),
}
const pin = {
  ...address,
  version: '1.2',
  version_id: 'c'.repeat(32),
  digest: '7'.repeat(64),
}
const item = {
  name: 'lan',
  version: pin.version,
  address,
  tool: null,
  description: 'Protect the compass',
  space: 'art',
}
const path = 'references/color.md'
const options = {
  spaces: [
    { id: address.space_id, name: item.space, provider: 'assets' as const },
  ],
  enabled: true,
  activation: true,
  suggest: true,
  studio: false,
}
const apply = vi.fn()
function shown({ files, host }: MethodRequest) {
  return {
    pin,
    host,
    name: item.name,
    description: item.description,
    automatic: true,
    can_render: false,
    resources: [
      { path, size: 12, readable: true },
      { path: 'scripts/example.py', size: 100, readable: false },
    ],
    context: {
      name: item.name,
      version: pin.version,
      instructions: '<img src=x onerror=alert(1)>',
      references: files.map((path) => ({ path, text: 'Keep teal' })),
    },
  }
}
async function until(done: () => boolean) {
  const end = Date.now() + 2500
  while (!done() && Date.now() < end)
    await act(async () => new Promise<void>((r) => setTimeout(r, 10)))
  expect(done()).toBe(true)
}
const get = (selector: string) =>
  document.querySelector<HTMLElement>('dialog[open] ' + selector)
async function show() {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MethodPicker
          goal="protect the compass"
          host="agent"
          options={options}
          uses={[]}
          onApply={apply}
          onClose={() => {}}
        />
      </QueryClientProvider>,
    ),
  )
  await until(() => !!get('.mu-hit'))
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
    user: { id: 'user', tenant_id: 'tenant' } as UserInfo,
  })
  apply.mockClear()
  vi.spyOn(skillUse, 'discover').mockResolvedValue({
    items: [item],
    next: null,
  })
  vi.spyOn(skillUse, 'preview').mockImplementation(async (r) => shown(r))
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
it('suggestions stay metadata-only until opened and a selected reference pins its exact edition', async () => {
  await show()
  await act(async () => get('.mu-suggest')!.click())
  await until(
    () =>
      !!get('.mu-hit') && vi.mocked(skillUse.discover).mock.calls.length === 2,
  )
  expect(skillUse.preview).not.toHaveBeenCalled()
  expect(vi.mocked(skillUse.discover).mock.calls.at(-1)![0]).toMatchObject({
    implicit: true,
    query: 'protect the compass',
  })
  await act(async () => get('.mu-hit')!.click())
  await until(() => !!get('.mu-refs [role=checkbox]'))
  expect(get('.mu-read img')).toBeNull()
  expect(get('.mu-description')!.textContent).not.toContain(
    'scripts/example.py',
  )
  expect(apply).not.toHaveBeenCalled()
  await act(async () => get('.mu-refs [role=checkbox]')!.click())
  await until(() => !!get('.mu-read')?.textContent?.includes('Keep teal'))
  expect(vi.mocked(skillUse.preview).mock.calls.at(-1)![0]).toMatchObject({
    implicit: true,
    files: [path],
    expected: pin,
  })
  await act(async () => get('.mu-action button')!.click())
  expect(apply.mock.calls[0][0].use).toEqual({
    pin,
    files: [path],
    implicit: true,
  })
  expect(JSON.stringify(apply.mock.calls)).not.toContain('Keep teal')
})
it('a withdrawn version cannot be attached from the previous preview', async () => {
  await show()
  await act(async () => get('.mu-hit')!.click())
  await until(() => !!get('.mu-refs [role=checkbox]'))
  vi.mocked(skillUse.preview).mockRejectedValueOnce(
    new APIError(409, 'SKILL_CHANGED', 'internal'),
  )
  await act(async () => get('.mu-refs [role=checkbox]')!.click())
  await until(() => !!get('[role=alert]'))
  expect(get('.mu-read')).toBeNull()
  expect(get('.mu-action button')?.hasAttribute('disabled')).toBe(true)
  expect(get('[role=alert]')!.textContent).not.toContain('internal')
})

it('shows normalized progress and zoom for every key, without inventing a duration', async () => {
  await act(async () =>
    root.render(
      <Flight
        operation={{
          tool: 'camera/1',
          points: [
            { at: 0, x: 500, y: 500, zoom: 100 },
            { at: 2254, x: 500, y: 500, zoom: 102 },
            { at: 8028, x: 500, y: 500, zoom: 114 },
            { at: 10000, x: 500, y: 500, zoom: 116 },
          ],
        }}
      />,
    ),
  )
  expect(
    [...host.querySelectorAll('ol li')].map((li) => [
      li.querySelector('span')?.textContent,
      li.querySelector('strong')?.textContent,
    ]),
  ).toEqual([
    ['0%', '100%'],
    ['22.54%', '102%'],
    ['80.28%', '114%'],
    ['100%', '116%'],
  ])
})

it('rechecks a knowledge release on attach and clears a revoked preview without applying it', async () => {
  const source = { ...address, provider: 'knowledge' as const }
  const edition = { ...pin, ...source }
  vi.mocked(skillUse.discover).mockResolvedValue({
    items: [{ ...item, address: source }],
    next: null,
  })
  vi.mocked(skillUse.preview).mockImplementation(async (req) => ({
    ...shown(req),
    pin: edition,
    automatic: false,
    compiled_node: 'b'.repeat(16),
    resources: [{ path: 'SKILL.md', size: 20, readable: false }],
  }))
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MethodPicker
          host="agent"
          goal=""
          options={{
            ...options,
            knowledge: true,
            spaces: [
              { id: address.space_id, name: item.space, provider: 'knowledge' },
            ],
          }}
          uses={[]}
          onApply={apply}
          onClose={() => {}}
        />
      </QueryClientProvider>,
    ),
  )
  await until(() => !!get('.mu-hit'))
  await act(async () => get('.mu-hit')!.click())
  await until(() => !!get('.mu-description a'))
  expect(get('.mu-description a')!.getAttribute('href')).toContain(
    '&version=' + pin.version_id,
  )
  vi.mocked(skillUse.preview).mockRejectedValue(
    new APIError(404, 'revoked', 'hidden'),
  )
  await act(async () => get('.mu-action button')!.click())
  await until(() => !!get('.mu-description [role=alert]'))
  expect(vi.mocked(skillUse.preview).mock.calls.at(-1)?.[0].expected).toEqual(
    edition,
  )
  expect(get('.mu-read')).toBeNull()
  expect(apply).not.toHaveBeenCalled()
})
