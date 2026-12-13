import { act, type ComponentProps } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { projectTenantModels } from '@/api/llm'
import type { TenantModel } from '@/api/llm-provider-types'
import { ChatModelSelector } from '@/components/chat/ChatModelSelector'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import {
  byRole,
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'

const { render, cleanup } = createReactHarness()
const id = (n: number) => String(n).padStart(32, '0')
const registration = (
  n: number,
  patch: Partial<TenantModel> = {},
): TenantModel => ({
  id: id(n),
  name: 'same-model',
  provider_id: 'a',
  provider_name: 'OpenAI',
  instance_id: String(n),
  instance_name: 'route-' + n,
  model_types: ['chat'],
  status: 'active',
  effective_status: 'active',
  is_tools: false,
  max_tokens: 128000,
  ...patch,
})
const models = projectTenantModels([
  registration(1),
  registration(2, { is_tools: true }),
  registration(3, { model_types: ['chat', 'image2text'], is_tools: true }),
  registration(4, { model_types: ['image2text'], provider_name: 'DeepSeek' }),
  registration(5, {
    model_types: ['chat', 'image2text'],
    is_tools: true,
    effective_status: 'inactive',
  }),
])
const onSelect = vi.fn()
const onSubmit = vi.fn()
let restore: () => void
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  restore = installFloatingDom()
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  restore()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const picker = (
  props: Partial<ComponentProps<typeof ChatModelSelector>> = {},
) =>
  render(
    <MemoryRouter>
      <form onSubmit={onSubmit}>
        <ChatModelSelector
          models={models}
          selectedModelName={id(1)}
          onSelect={onSelect}
          task={{ tools: true, vision: true }}
          variant="minimal"
          {...props}
        />
      </form>
    </MemoryRouter>,
  )
const trigger = () =>
  document.querySelector<HTMLButtonElement>('button[role=combobox]')!
const values = () => byRole('option').map((row) => row.dataset.value)
const headings = () =>
  [...document.querySelectorAll('[data-command-heading]')].map(
    (node) => node.textContent,
  )
const search = () =>
  document.querySelector<HTMLInputElement>('input[role=combobox]')!

it('ranks matching connections first, keeps non-matches selectable and never silently changes the current ID', async () => {
  await picker()
  const button = trigger()
  expect(button.type).toBe('button')
  expect(button.textContent).toContain('same-model · route-1')
  expect(button.textContent).toContain('Tool calling disabled')
  const descriptions = button
    .getAttribute('aria-describedby')!
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
  expect(descriptions).toEqual([
    'same-model · route-1',
    'Tool calling disabled',
  ])
  await press('ArrowDown', button)
  await vi.waitFor(() => expect(document.activeElement).toBe(search()))
  expect(headings()).toEqual([
    'Supports images and tools',
    'Vision unconfirmed',
    'Tool calling disabled',
  ])
  expect(values()).toEqual([id(3), id(2), id(1), id(4)])
  expect(byRole('option')[2].getAttribute('aria-selected')).toBe('true')
  expect(document.body.textContent).not.toContain(id(3))
  expect(onSelect).not.toHaveBeenCalled()
  await act(async () => byRole('option')[3].click())
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(id(4))
  expect(onSubmit).not.toHaveBeenCalled()
})

it('retains provider and connection search, IME handling, keyboard activation and parent form isolation', async () => {
  await picker({ selectedModelName: id(2) })
  await press('ArrowUp', trigger())
  const box = search()
  // Simulate an upward-opening picker on a narrow screen. The search field
  // should stay in place as results narrow to one.
  const popup = box.closest<HTMLElement>('[role="dialog"]')!
  popup.dataset.side = 'top'
  Object.defineProperty(popup, 'offsetHeight', { value: 380 })
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(box, 'OpenAI route-3')
    box.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(values()).toEqual([id(3)])
  expect(popup.style.height).toBe('380px')
  await act(async () => {
    box.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        isComposing: true,
      }),
    )
  })
  expect(onSelect).not.toHaveBeenCalled()
  await press('Enter', box)
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(id(3))
  expect(onSubmit).not.toHaveBeenCalled()
})

it('applies only active task constraints and restores provider groups when requirements disappear', async () => {
  await picker({ task: { tools: false, vision: true } })
  await press('Enter', trigger())
  expect(headings()).toEqual(['Supports images', 'Vision unconfirmed'])
  expect(values()).toEqual([id(3), id(4), id(1), id(2)])
  await picker({ task: { tools: true, vision: false } })
  expect(headings()).toEqual(['Supports tools', 'Tool calling disabled'])
  expect(values()).toEqual([id(2), id(3), id(1), id(4)])
  await picker({ task: { tools: false, vision: false } })
  expect(headings()).toEqual(['OpenAI', 'DeepSeek'])
  expect(values()).toEqual([id(1), id(2), id(3), id(4)])
  expect(onSelect).not.toHaveBeenCalled()
})

it('treats missing metadata as unconfirmed and a legacy image2text row as vision-capable without guessing from names', async () => {
  await setProductLanguage('zh-CN')
  await picker({
    models: {
      provider: {
        tags: '',
        llm: [
          { name: 'vision-pro', type: 'chat', used_token: 0 },
          { name: 'plain', type: 'image2text', used_token: 0 },
        ],
      },
    },
    selectedModelName: 'vision-pro',
  })
  expect(trigger().textContent).toContain('图片和工具能力待确认')
  await press('Enter', trigger())
  expect(headings()).toEqual(['工具调用待确认', '图片和工具能力待确认'])
  expect(values()).toEqual(['plain', 'vision-pro'])
  expect(onSelect).not.toHaveBeenCalled()
})

it('explains an app lock, including apps without a model reference, and suppresses stale capability hints on failure', async () => {
  await picker({ lockedByApp: true })
  expect(trigger().disabled).toBe(true)
  expect(trigger().textContent).toContain('Set by app')
  expect(trigger().textContent).not.toContain('Tool calling disabled')
  await picker({ lockedByApp: true, selectedModelName: null, models: {} })
  expect(trigger().textContent).toContain('App default')
  expect(trigger().disabled).toBe(true)
  await picker({ error: 'offline' })
  expect(trigger().textContent).toContain('route-1')
  expect(trigger().textContent).not.toContain('Tool calling disabled')
  expect(trigger().disabled).toBe(true)
  expect(onSelect).not.toHaveBeenCalled()
})
