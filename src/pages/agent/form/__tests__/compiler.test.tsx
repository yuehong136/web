import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  compilationAPI,
  type CompilationGroup,
} from '@/api/knowledge-compilation'
import {
  installFloatingDom,
  findOption,
} from '@/components/ui/__tests__/helpers/floating-dom'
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
  templates: [{ id: name, kind, config: {} }],
})
const groups = [
  group('Atlas', 'tree'),
  group('Guide', 'knowledge_graph'),
  group('Wiki', 'artifacts'),
  group('Dataset', 'tree', 'dataset'),
]
const list = { groups, total: groups.length }
const renderForm = async (ids: string[]) => {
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
          formData: { llm_id: 'chat', compilation_template_group_ids: ids },
        }}
      >
        <CompilerForm />
      </FormBindingContext.Provider>
    </QueryClientProvider>,
  )
  return Object.assign(() => draft?.read().compilation_template_group_ids, {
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
})
afterEach(async () => {
  await cleanup()
  restore()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('preserves saved lists until the owner chooses one file group and writes a list', async () => {
  const read = await renderForm(['atlas', 'guide'])
  await until(() => expect(picker()).toBeTruthy())
  expect(read()).toEqual(['atlas', 'guide'])
  expect(document.body.textContent).toContain('uses 2 groups')
  expect(
    [...document.querySelectorAll('li')].map((li) => li.textContent),
  ).toEqual(['Atlas', 'Guide'])
  await act(async () => picker()!.click())
  await until(() => expect(findOption('Guide')).toBeTruthy())
  expect(findOption('Wiki')).toBeUndefined()
  expect(findOption('Dataset')).toBeUndefined()
  expect(document.body.textContent).toContain('summary tree')
  await act(async () => findOption('Guide')!.click())
  expect(read()).toEqual(['guide'])
  expect(picker()?.textContent).toBe('Guide')
  expect(document.body.textContent).not.toContain('uses 2 groups')
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('fieldset button[aria-label^="Clear"]')!
      .click(),
  )
  expect(read()).toEqual([])
})
it('keeps missing selections through a failed catalogue request until explicitly removed', async () => {
  vi.mocked(compilationAPI.groups).mockRejectedValueOnce(
    new Error('unavailable'),
  )
  const read = await renderForm(['gone', 'atlas'])
  await until(() => expect(button('Retry')).toBeTruthy())
  expect(picker()).toBeNull()
  expect(read()).toEqual(['gone', 'atlas'])
  await act(async () => button('Retry')!.click())
  await until(() => expect(button('Remove unavailable')).toBeTruthy())
  expect(read()).toEqual(['gone', 'atlas'])
  await act(async () => button('Remove unavailable')!.click())
  expect(read()).toEqual(['atlas'])
  expect(picker()?.textContent).toBe('Atlas')
})
it('does not load the personal catalogue or expose selections in a shared pipeline', async () => {
  owner.mockReturnValue('another-owner')
  const read = await renderForm(['secret-old', 'atlas'])
  expect(compilationAPI.groups).not.toHaveBeenCalled()
  expect(picker()).toBeNull()
  expect(document.body.textContent).not.toContain('secret-old')
  expect(document.body.textContent).toContain('Only the pipeline owner')
  expect(read()).toEqual(['secret-old', 'atlas'])
})

it('lets the owner clear the model without changing saved file groups', async () => {
  const read = await renderForm(['atlas'])
  await until(() => expect(picker()?.textContent).toContain('Atlas'))
  expect(read.model()).toBe('chat')
  const clear = document.querySelector<HTMLButtonElement>(
    'button[aria-label^="Clear"]',
  )!
  await act(async () => clear.click())
  expect(read.model()).toBe('')
  expect(document.body.textContent).toContain(
    'Use the template or default model',
  )
  expect(read()).toEqual(['atlas'])
})
