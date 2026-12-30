import { act, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ModelCatalogDialog } from '../model-catalog-dialog'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'

const mocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  catalogDetail: vi.fn(),
  copy: vi.fn(),
}))
vi.mock('@/api/llm-providers', () => ({
  modelProvidersAPI: {
    catalog: mocks.catalog,
    catalogDetail: mocks.catalogDetail,
  },
}))
vi.mock('@/hooks/use-llm-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-llm-request')>()),
  useFetchFactories: () => ({
    factories: [{ name: 'OpenAI' }],
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils')>()),
  copyToClipboard: mocks.copy,
}))

const offer = (
  provider_name: string,
  model_name: string,
  region = '',
  is_tools = false,
) => ({
  provider_name,
  region,
  model_name,
  model_types: ['chat'],
  context_length: 200000,
  is_tools,
})
const sol = {
  name: 'gpt-6.2-sol',
  alias: [],
  model_types: ['chat', 'image2text'],
  context_length: 1050000,
  is_tools: false,
  providers: [{ ...offer('OpenAI', 'gpt-6.2-sol'), context_length: 1050000 }],
}
const glm = {
  name: 'glm-5.3',
  alias: ['zai-org/GLM-5.3'],
  model_types: ['chat'],
  context_length: 200000,
  max_output: 128000,
  is_tools: true,
  providers: [
    { ...offer('ZHIPU-AI', 'glm-5.3', '', true), max_output: 64000 },
    { ...offer('SILICONFLOW', 'zai-org/GLM-5.3', 'cn'), max_output: 0 },
    offer('SILICONFLOW', 'zai-org/GLM-5.3', 'intl'),
    offer('Astraflow', 'glm-5.3'),
    offer('Astraflow-CN', 'glm-5.3'),
  ],
}
let root: Root, container: HTMLDivElement, client: QueryClient
let native: ReturnType<typeof stubNativeDialog>
const rows = () => [
  ...document.querySelectorAll<HTMLButtonElement>('li > button[aria-expanded]'),
]
const rowNames = () =>
  rows().map((row) => row.querySelector('.font-medium')?.textContent)
const chip = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('fieldset button')].find(
    (button) => button.textContent?.startsWith(name),
  )!
const search = async (value: string) => {
  await act(async () => {
    const input =
      document.querySelector<HTMLInputElement>('input[type=search]')!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const expand = async (index = 0) => {
  await act(async () => rows()[index].click())
  await vi.waitFor(() =>
    expect(document.querySelectorAll('tbody tr').length).toBeGreaterThan(0),
  )
}

/** The page owns the button, as its head shows it. */
function Harness() {
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button
        ref={opener}
        aria-label="Model catalog"
        onClick={() => setOpen(true)}
      />
      <ModelCatalogDialog
        open={open}
        onOpenChange={setOpen}
        returnFocusRef={opener}
      />
    </>
  )
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.resetAllMocks()
  mocks.copy.mockResolvedValue(undefined)
  native = stubNativeDialog()
  await changeLanguage('en-US')
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  mocks.catalog.mockResolvedValue([sol, glm])
  mocks.catalogDetail.mockImplementation(
    async (_provider: string, _region: string, name: string) =>
      [sol, glm].find((row) => [row.name, ...row.alias].includes(name)),
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    ),
  )
  expect(mocks.catalog).not.toHaveBeenCalled()
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Model catalog"]')!
      .click(),
  )
  await act(() => vi.dynamicImportSettled())
  await vi.waitFor(() => expect(rows()).toHaveLength(2))
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  native.restore()
  vi.unstubAllGlobals()
})

it('finds a provider preset in the whole catalog however its version is typed', async () => {
  expect(mocks.catalog).toHaveBeenCalledWith('', '', expect.anything())
  for (const query of [
    'gpt-6.2',
    'GPT 6.2',
    'gpt62',
    'sol 6.2',
    'openai 6.2',
    'vision',
  ]) {
    await search(query)
    expect(rowNames(), query).toEqual(['gpt-6.2-sol'])
  }
  await search('gpt 7')
  expect(document.body.textContent).toContain('No results')
})

it("shows each row's maker, providers, capabilities and context", () => {
  const [gpt, glmRow] = rows()
  // The maker's mark comes from the model family, not from a provider.
  expect(gpt.querySelector('[aria-label="OpenAI"]')).not.toBeNull()
  expect(glmRow.querySelector('[aria-label="Z.ai"]')).not.toBeNull()
  expect(gpt.textContent).toContain('OpenAI')
  expect(glmRow.textContent).toContain('4 providers')
  expect(glmRow.textContent).toContain(
    'ZHIPU-AI, SILICONFLOW, Astraflow, Astraflow-CN',
  )
  expect(gpt.textContent).toContain('ChatVision')
  expect(glmRow.textContent).toContain('ChatTool calling')
  expect(gpt.textContent).toContain('1M')
  expect(gpt.textContent).toContain('Context: 1,050,000 tokens')
  expect(glmRow.textContent).toContain('200K')
})

it('filters by every chosen capability, counting the current results', async () => {
  expect(chip('All').textContent).toBe('All2')
  expect(chip('Vision').textContent).toBe('Vision1')
  expect(chip('Tool calling').textContent).toBe('Tool calling1')
  await act(async () => chip('Chat').click())
  expect(rowNames()).toEqual(['gpt-6.2-sol', 'glm-5.3'])
  await act(async () => chip('Tool calling').click())
  expect(rowNames()).toEqual(['glm-5.3'])
  expect(chip('Tool calling').getAttribute('aria-pressed')).toBe('true')
  await act(async () => chip('All').click())
  expect(rowNames()).toHaveLength(2)
  await search('sol')
  expect(chip('All').textContent).toBe('All1')
  expect(chip('Tool calling')).toBeUndefined()
})

it('names the matching spelling and lists each preset in the details', async () => {
  await search('zai-org')
  expect(rowNames()).toEqual(['glm-5.3'])
  expect(rows()[0].textContent).toContain('Matched zai-org/GLM-5.3')
  await expand()
  expect(document.querySelectorAll('tbody tr')).toHaveLength(5)
  expect(mocks.catalogDetail).toHaveBeenCalledWith(
    '',
    '',
    'zai-org/GLM-5.3',
    expect.anything(),
  )
  const headers = [...document.querySelectorAll('thead th')].map(
    (cell) => cell.textContent,
  )
  expect(headers).toEqual([
    'Provider',
    'Model ID',
    'Capabilities',
    'Context',
    'Maximum output tokens',
  ])
  const cells = [...document.querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('td')].map((cell) => cell.textContent),
  )
  expect(cells[0]).toEqual([
    'ZHIPU-AI',
    'glm-5.3',
    'ChatTool calling',
    '200KContext: 200,000 tokens',
    '64,000',
  ])
  expect(cells[1].at(-1)).toBe('0')
  expect(cells[2].at(-1)).toBe('—')
  expect(document.body.textContent).toContain('128,000128K')
  expect(cells[2].slice(0, 3)).toEqual([
    'SILICONFLOWInternational',
    'zai-org/GLM-5.3',
    'Chat',
  ])
  expect(document.body.textContent).toContain('200,000200K')
})

it('leaves out the context a preset does not declare', async () => {
  const seedance = {
    name: 'doubao-seedance-2-5-260628',
    alias: [],
    model_types: ['video_generation'],
    context_length: 0,
    is_tools: false,
    providers: [
      {
        ...offer('VolcEngine', 'doubao-seedance-2-5-260628'),
        model_types: ['video_generation'],
        context_length: 0,
      },
    ],
  }
  mocks.catalog.mockResolvedValue([sol, glm, seedance])
  mocks.catalogDetail.mockResolvedValue(seedance)
  await act(async () => client.refetchQueries())
  await vi.waitFor(() => expect(rows()).toHaveLength(3))
  await search('seedance')
  expect(rows()[0].textContent).not.toMatch(/\b0\b/)
  await expand()
  const cells = [...document.querySelectorAll('tbody td')].map(
    (cell) => cell.textContent,
  )
  expect(cells.at(-1)).toBe('—')
  expect(document.body.textContent).not.toContain('Maximum tokens')
})

it("copies a provider's model ID", async () => {
  await search('zai-org')
  await expand()
  const copy = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Copy model ID zai-org/GLM-5.3"]',
  )!
  await act(async () => copy.click())
  expect(mocks.copy).toHaveBeenCalledWith('zai-org/GLM-5.3')
})
