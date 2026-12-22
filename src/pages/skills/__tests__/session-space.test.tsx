import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillsAPI } from '@/api/skills'
import type { SkillSpace } from '@/api/skill-types'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'
import { SkillSpaceDialog } from '../skill-space-dialog'

const privateSpace: SkillSpace = {
  id: 'a'.repeat(32),
  root_folder_id: 'b'.repeat(32),
  name: 'Example',
  description: '',
  session_only: true,
  state: 'active',
  backend_owner: 'python',
  revision: 1,
  active_generation_id: null,
  create_time: 0,
  update_time: 0,
}
let root: Root,
  host: HTMLDivElement,
  client: QueryClient,
  dialog: ReturnType<typeof stubNativeDialog>
const close = vi.fn()
const checkbox = () =>
  document.querySelector<HTMLButtonElement>('dialog[open] [role=checkbox]')
async function render(enabled: boolean, space?: SkillSpace) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SkillSpaceDialog
          onClose={close}
          space={space}
          sessionSpaces={enabled}
        />
      </QueryClientProvider>,
    ),
  )
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  dialog = stubNativeDialog()
  client = new QueryClient()
  close.mockClear()
  await changeLanguage('en-US')
  vi.spyOn(skillsAPI, 'createSpace').mockResolvedValue(privateSpace)
  vi.spyOn(skillsAPI, 'updateSpace').mockResolvedValue(privateSpace)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  dialog.restore()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function save() {
  await act(async () => {
    document
      .querySelector<HTMLFormElement>('dialog[open] form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await new Promise<void>((resolve) => setTimeout(resolve, 6))
  })
  expect(close).toHaveBeenCalledOnce()
}

it.each([true, false])(
  'only submits a private create request with an explicit choice (%s)',
  async (enabled) => {
    await render(enabled)
    const name = document.querySelector<HTMLInputElement>(
      'dialog[open] input[name="name"]',
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(name, 'Example')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    if (enabled) {
      expect(checkbox()!.getAttribute('aria-checked')).toBe('false')
      await act(async () => checkbox()!.click())
      await render(false)
      // Refetching capabilities while typing must not turn a private request into a public one.
      expect(checkbox()!.getAttribute('aria-checked')).toBe('true')
    } else expect(checkbox()).toBeNull()
    await save()
    expect(skillsAPI.createSpace).toHaveBeenCalledWith({
      name: 'Example',
      description: '',
      ...(enabled ? { session_only: true } : {}),
    })
  },
)
it('shows the immutable policy when renaming a personal space and never sends it as a patch', async () => {
  await render(true, privateSpace)
  expect(checkbox()).toBeNull()
  expect(document.querySelector('dialog[open]')!.textContent).toContain(
    'Limit access',
  )
  await save()
  expect(skillsAPI.updateSpace).toHaveBeenCalledWith(privateSpace.id, {
    name: 'Example',
    description: '',
    revision: 1,
  })
})
