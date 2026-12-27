import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { FormProvider, useForm } from 'react-hook-form'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeFiles } from '@/api/knowledge-files'
import { agentAPI } from '@/api/agent'
import { setProductLanguage } from '@/locales/i18n'
import type { AgentFlow, AgentListResponse } from '@/types/agent'
import {
  getDefaultFormValues,
  type KnowledgeSettingsFormData,
} from '@/types/knowledge-form'
import { PipelineSelect } from '../settings/PipelineSelect'
import { buildKnowledgeSettingsUpdate } from '../settings/knowledge-settings-form-values'

const first = '1'.repeat(32)
const second = '2'.repeat(32)
const node = 'Extractor:same'
const catalog = [
  { id: first, title: 'Flow A' },
  { id: second, title: 'Flow B' },
].map((row) => ({
  ...row,
  tenant_id: 'owner',
  canvas_category: 'dataflow_canvas',
}))
function canvas(id: string, count: number) {
  return {
    ...catalog.find((item) => item.id === id)!,
    description: '',
    canvas_type: 'pipeline',
    user_id: 'owner',
    permission: 'me',
    create_time: 1,
    update_time: 1,
    dsl: {
      history: [],
      messages: [],
      reference: [],
      globals: {},
      retrieval: [],
      components: {
        [node]: {
          upstream: [],
          downstream: [],
          obj: {
            component_name: 'Extractor',
            params: { auto_questions: count },
          },
        },
      },
    },
  } satisfies AgentFlow
}

let container: HTMLDivElement
let root: Root
let queries: QueryClient
let read: () => ReturnType<typeof buildKnowledgeSettingsUpdate>
const fetch = vi.fn<typeof agentAPI.fetchAgent>()
const originalScroll = Element.prototype.scrollIntoView
const stored = {
  ...getDefaultFormValues(),
  name: 'Library',
  parseType: 2,
  pipeline_id: first,
} as KnowledgeSettingsFormData
function Probe({ saved }: { saved: number }) {
  const form = useForm<KnowledgeSettingsFormData>({ defaultValues: stored })
  useEffect(() => {
    read = () =>
      buildKnowledgeSettingsUpdate('dataset', form.getValues(), stored)
  }, [form])
  return (
    <FormProvider {...form}>
      <PipelineSelect
        datasetId="dataset"
        tenantId="owner"
        initialId={first}
        initialConfig={{ [node]: { auto_questions: saved } }}
      />
    </FormProvider>
  )
}
const picker = () =>
  container.querySelector<HTMLInputElement>('[role="combobox"]')!
const count = () =>
  container.querySelector<HTMLInputElement>('details input[max="10"]')
async function wait(check: () => void) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      check()
    },
    { timeout: 10000 },
  )
}
async function render(saved = 4) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <MemoryRouter>
          <Probe saved={saved} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await wait(() => expect(picker()?.value).toBe('Flow A'))
}
async function openParameters() {
  await act(async () => container.querySelector('summary')!.click())
}
async function choose(title: string) {
  await act(async () => {
    picker().focus()
    picker().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  const item = () =>
    [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (row) => row.textContent === title,
    )
  await wait(() => expect(item()).toBeTruthy())
  await act(async () => item()!.click())
  await wait(() => expect(picker().value).toBe(title))
}
async function edit(value: number) {
  await act(async () => {
    const input = count()!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, String(value))
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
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
  Element.prototype.scrollIntoView = () => {}
  await setProductLanguage('en-US')
  queries = new QueryClient()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  fetch.mockReset()
  vi.spyOn(agentAPI, 'fetchAgent').mockImplementation(fetch)
  vi.spyOn(agentAPI, 'listAgents').mockResolvedValue({
    total: catalog.length,
    canvas: catalog,
  } as AgentListResponse)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  queries.clear()
  Element.prototype.scrollIntoView = originalScroll
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('never carries a patch to the same operator ID on another pipeline and restores only persisted overrides on return', async () => {
  fetch.mockImplementation(async (id) => canvas(id, id === first ? 9 : 2))
  await render()
  await openParameters()
  await wait(() => expect(count()?.value).toBe('4'))
  await edit(0)
  expect(read().parser_config).toEqual({ [node]: { auto_questions: 0 } })
  await choose('Flow B')
  expect(read()).toMatchObject({ pipeline_id: second, parser_config: null })
  await openParameters()
  await wait(() => expect(count()?.value).toBe('2'))
  await edit(6)
  expect(read().parser_config).toEqual({ [node]: { auto_questions: 6 } })
  await choose('Flow A')
  await openParameters()
  await wait(() => expect(count()?.value).toBe('4'))
  expect(read()).toMatchObject({ pipeline_id: first, parser_config: null })
  await render(7)
  expect(count()?.value).toBe('7')
})

it('ignores late B results after a quick A to B to A switch and retries mismatched canvas details', async () => {
  let resolve!: (value: AgentFlow) => void
  const slow = new Promise<AgentFlow>((done) => {
    resolve = done
  })
  fetch
    .mockImplementationOnce(() => slow)
    .mockResolvedValueOnce(canvas(second, 8))
    .mockResolvedValueOnce(canvas(first, 5))
  await render()
  await choose('Flow B')
  await openParameters()
  await wait(() => expect(fetch).toHaveBeenCalledWith(second))
  await choose('Flow A')
  await openParameters()
  await wait(() =>
    expect(container.querySelector('details [role="alert"]')).toBeTruthy(),
  )
  expect(count()).toBeNull()
  await act(async () =>
    container.querySelector<HTMLButtonElement>('details button')!.click(),
  )
  await wait(() => expect(count()?.value).toBe('4'))
  await edit(1)
  await act(async () => {
    resolve(canvas(second, 6))
    await slow
  })
  expect(fetch.mock.calls).toEqual([[second], [first], [first]])
  expect(count()?.value).toBe('1')
  expect(read()).toMatchObject({
    pipeline_id: first,
    parser_config: { [node]: { auto_questions: 1 } },
  })
})

it('edits just the selected source and tag count, retaining earlier changes across a failed list, navigation and cancellation', async () => {
  fetch.mockImplementation(async (id) => canvas(id, 2))
  const file = (name: string, type = 'file', parent_id = 'root') => ({
    id: name,
    name,
    type,
    parent_id,
    kbs_info: [],
  })
  const list = vi
    .spyOn(knowledgeFiles, 'list')
    .mockRejectedValueOnce(new Error('private reason'))
    .mockImplementation(async (parent, page) => {
      if (parent === 'examples')
        return {
          folder: parent,
          total: 2,
          entries: [
            file('Training.CSV', 'file', parent),
            file('other.xlsx', 'file', parent),
          ],
        }
      if (page === 2)
        return {
          folder: 'root',
          total: 21,
          entries: [file('examples', 'folder')],
        }
      return {
        folder: 'root',
        total: 21,
        entries: [
          file('not-tags.pdf'),
          { ...file('private.csv'), source_type: 'knowledgebase' },
          file('.knowledgebase', 'folder'),
        ],
      }
    })
  const click = async (label: string) => {
    const control = () =>
      [...container.querySelectorAll('details button')].find(
        (button) => button.textContent === label,
      ) as HTMLButtonElement | undefined
    await wait(() => expect(control()?.disabled).toBe(false))
    await act(async () => control()!.click())
  }
  await render()
  await openParameters()
  await wait(() => expect(count()?.value).toBe('4'))
  await edit(7)
  expect(list).not.toHaveBeenCalled()
  await click('Choose tag file')
  await wait(() =>
    expect(container.textContent).toContain('Could not load the file list'),
  )
  expect(container.textContent).not.toContain('private reason')
  await click('Retry')
  await wait(() =>
    expect(container.textContent).toContain('No supported tag files'),
  )
  expect(container.textContent).not.toMatch(
    /private\.csv|not-tags|\.knowledgebase/,
  )
  await click('Next')
  await click('examples')
  await click('Back')
  await click('examples')
  await click('Training.CSV')
  expect(list).toHaveBeenCalledWith('examples', 1, expect.any(AbortSignal))
  const input = container.querySelector<HTMLInputElement>(
    'input[id$="-auto_tags"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, '5')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const payload = {
    [node]: { auto_questions: 7, auto_tags: 5, tag_file_id: 'Training.CSV' },
  }
  expect(read().parser_config).toEqual(payload)
  await click('Choose tag file')
  await click('Cancel')
  expect(read().parser_config).toEqual(payload)
  await click('Clear')
  expect(read().parser_config).toEqual({
    [node]: { auto_questions: 7, auto_tags: 5 },
  })
})
