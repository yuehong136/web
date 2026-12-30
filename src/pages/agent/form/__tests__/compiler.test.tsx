import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  compilationAPI,
  type CompilationGroup,
} from '@/api/knowledge-compilation'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import {
  FormBindingContext,
  type OperatorDraft,
} from '../../hooks/form-binding-context'
import { CompilerForm } from '../compiler'

const owner = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/model-owner', () => ({ useSharedModelOwner: owner }))
vi.mock('../../store', () => ({ default: () => vi.fn() }))
vi.mock('../components', async () => ({
  ...(await import('../components/form-wrapper')),
  Output: () => null,
  buildOutputList: vi.fn(),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useLLMGroupedOptions: () => ({
    options: [{ value: 'chat', label: 'Managed model' }],
  }),
}))

const { render, cleanup } = createReactHarness()
let client: QueryClient
let restore: () => void
const group = (
  name: string,
  kind: string,
  scope: CompilationGroup['scope'] = 'file',
): CompilationGroup => ({
  id: name.toLowerCase(),
  name,
  scope,
  templates: [{ id: name, name: name + ' entry', kind, config: {} }],
})
const groups = [
  group('Atlas', 'tree'),
  group('Guide', 'knowledge_graph'),
  group('Wiki', 'wiki'),
  group('Dataset', 'tree', 'dataset'),
]
const list = { groups, total: groups.length }
const renderForm = async (source: Record<string, unknown> = {}) => {
  let draft: OperatorDraft | null
  const registerDraft = (value: OperatorDraft | null) => {
    draft = value
  }
  await render(
    <QueryClientProvider client={client}>
      <FormBindingContext.Provider
        value={{
          nodeId: 'compiler',
          registerDraft,
          formData: { llm_id: 'chat', ...source },
        }}
      >
        <CompilerForm />
      </FormBindingContext.Provider>
    </QueryClientProvider>,
  )
  return Object.assign(() => draft?.read(), {
    validate: () => draft?.validate(),
    model: () => draft?.read().llm_id,
  })
}
const until = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    check()
  })
const findOption = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (entry) =>
      !entry.closest('[hidden],[inert]') &&
      [...entry.querySelectorAll('span')].some(
        (part) => part.textContent?.trim() === text,
      ),
  )
const picker = () =>
  document.querySelector<HTMLButtonElement>('fieldset button[role="combobox"]')
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((item) =>
    item.textContent?.includes(text),
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  restore = installFloatingDom()
  owner.mockReturnValue(null)
  await setProductLanguage('en-US')
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(compilationAPI, 'groups').mockResolvedValue(list)
  vi.spyOn(compilationAPI, 'templates').mockResolvedValue([
    { id: 'tree', kind: 'tree', display_name: 'Summary tree', config: {} },
  ])
})
afterEach(async () => {
  await cleanup()
  restore()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('requires explicit reselection for legacy lists and writes exactly one source', async () => {
  const read = await renderForm({
    compilation_template_group_ids: ['atlas', 'guide'],
  })
  await until(() => expect(picker()).toBeTruthy())
  expect(document.body.textContent).toContain('needs review')
  expect(read()?.compilation_template_group_ids).toEqual(['atlas', 'guide'])
  await act(async () => {
    expect(await read.validate()).toBe(false)
  })
  await act(async () => picker()!.click())
  await until(() => expect(findOption('Guide')).toBeTruthy())
  expect(findOption('Wiki')).toBeUndefined()
  expect(findOption('Dataset')).toBeUndefined()
  for (const text of [
    'Template groups',
    'Saved templates',
    'Built-in templates',
    'summary tree',
  ])
    expect(document.body.textContent).toContain(text)
  await act(async () => findOption('Guide')!.click())
  expect(read()?.compilation_template_group_id).toBe('guide')
  expect(read()).not.toHaveProperty('compilation_template_group_ids')
  expect(picker()?.textContent).toBe('Guide')
  await act(async () => picker()!.click())
  await until(() => expect(findOption('Guide entry')).toBeTruthy())
  await act(async () => findOption('Guide entry')!.click())
  expect(read()?.compilation_template_id).toBe('Guide')
  expect(read()).not.toHaveProperty('compilation_template_group_id')
  await act(async () => picker()!.click())
  await until(() => expect(findOption('Summary tree')).toBeTruthy())
  await act(async () => findOption('Summary tree')!.click())
  expect(read()?.builtin_compiler_id).toBe('tree')
  expect(read()).not.toHaveProperty('compilation_template_id')
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('fieldset button[aria-label^="Clear"]')!
      .click(),
  )
  expect(read()).not.toHaveProperty('builtin_compiler_id')
  expect(read.model()).toBe('chat')
})
it('keeps a missing selection through failed requests until the owner chooses another', async () => {
  vi.mocked(compilationAPI.groups).mockRejectedValueOnce(
    new Error('unavailable'),
  )
  const read = await renderForm({ compilation_template_group_id: 'gone' })
  await until(() => expect(button('Retry')).toBeTruthy())
  expect(read()?.compilation_template_group_id).toBe('gone')
  await act(async () => button('Retry')!.click())
  await until(() =>
    expect(document.body.textContent).toContain('selection is unavailable'),
  )
  expect(read()?.compilation_template_group_id).toBe('gone')
  await act(async () => picker()!.click())
  await until(() => expect(findOption('Atlas')).toBeTruthy())
  await act(async () => findOption('Atlas')!.click())
  expect(read()?.compilation_template_group_id).toBe('atlas')
})
it('does not load the personal catalogue or expose selections in a shared pipeline', async () => {
  owner.mockReturnValue('another-owner')
  const read = await renderForm({ compilation_template_group_id: 'secret-old' })
  expect(compilationAPI.groups).not.toHaveBeenCalled()
  expect(button('New template group')).toBeUndefined()
  expect(picker()).toBeNull()
  expect(document.body.textContent).not.toContain('secret-old')
  expect(document.body.textContent).toContain('Only the pipeline owner')
  expect(read()?.compilation_template_group_id).toBe('secret-old')
  expect(compilationAPI.templates).not.toHaveBeenCalled()
})

it('lets the owner clear the model without changing saved file groups', async () => {
  const read = await renderForm({ compilation_template_group_id: 'atlas' })
  await until(() => expect(picker()?.textContent).toContain('Atlas'))
  expect(read.model()).toBe('chat')
  const clear = [
    ...document.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Clear"]',
    ),
  ].find((button) => !button.closest('fieldset'))!
  await act(async () => clear.click())
  expect(read.model()).toBe('')
  expect(document.body.textContent).toContain(
    'Use the template or default model',
  )
  expect(read()?.compilation_template_group_id).toBe('atlas')
})

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const submitGroup = async () =>
  act(async () =>
    dialog()!
      .querySelector<HTMLButtonElement>('form button[type=submit]')!
      .click(),
  )
const startGroup = async () => {
  await until(() => expect(button('New template group')).toBeTruthy())
  await act(async () => {
    button('New template group')!.click()
    await import('../create-compiler-group')
  })
  await until(() =>
    expect(dialog()?.querySelector('input[id$="-groupName"]')).toBeTruthy(),
  )
  const field = dialog()!.querySelector<HTMLInputElement>(
    'input[id$="-groupName"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, 'Map')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await submitGroup()
  await until(() =>
    expect(dialog()?.querySelector('[role=checkbox]')).toBeTruthy(),
  )
  expect(dialog()!.textContent).not.toContain('Wiki')
  await act(async () =>
    dialog()!.querySelector<HTMLButtonElement>('[role=checkbox]')!.click(),
  )
}

it.each(
  [
    {},
    { compilation_template_group_id: 'atlas' },
    { compilation_template_id: 'Atlas' },
    { builtin_compiler_id: 'tree' },
    { compilation_template_group_ids: ['atlas', 'guide'] },
    { compilation_template_group_id: 'missing' },
  ].map((source) => ({ source })),
)('creates a file group in place preserving $source', async ({ source }) => {
  const created = group('Map', 'list')
  const available = [...groups, created]
  vi.spyOn(compilationAPI, 'templates').mockResolvedValue([
    { id: 'list', kind: 'list', name: 'Topics', config: {} },
    { id: 'wiki', kind: 'wiki', name: 'Wiki', config: {} },
  ])
  const save = vi.spyOn(compilationAPI, 'saveGroup').mockResolvedValue(created)
  const read = await renderForm(source)
  await startGroup()
  expect(read()).toMatchObject(source)
  vi.mocked(compilationAPI.groups).mockResolvedValue({
    groups: available,
    total: available.length,
  })
  await submitGroup()
  await until(() => expect(dialog()).toBeNull())
  expect(save).toHaveBeenCalledOnce()
  expect(save.mock.calls[0][0]).toMatchObject({
    name: 'Map',
    templates: [{ kind: 'list' }],
  })
  expect(compilationAPI.groups).toHaveBeenCalledTimes(2)
  expect(read()).toMatchObject(
    Object.keys(source).length
      ? source
      : { compilation_template_group_id: 'map' },
  )
  expect(read.model()).toBe('chat')
  if (!Object.keys(source).length)
    expect(picker()?.textContent).toContain('Map')
})

it('keeps the draft when a save fails and cancel never applies a group', async () => {
  vi.spyOn(compilationAPI, 'templates').mockResolvedValue([
    { id: 'list', kind: 'list', name: 'Topics', config: {} },
  ])
  const save = vi
    .spyOn(compilationAPI, 'saveGroup')
    .mockRejectedValueOnce(new Error('unavailable'))
  const read = await renderForm()
  await startGroup()
  await submitGroup()
  await until(() =>
    expect(dialog()?.querySelector('[role=alert]')).toBeTruthy(),
  )
  expect(read()).not.toHaveProperty('compilation_template_group_id')
  expect(
    dialog()!.querySelector('[role=checkbox]')?.getAttribute('aria-checked'),
  ).toBe('true')
  await act(async () => button('Cancel')!.click())
  await until(() => expect(dialog()).toBeNull())
  expect(save).toHaveBeenCalledOnce()
  expect(read()).not.toHaveProperty('compilation_template_group_id')
})
