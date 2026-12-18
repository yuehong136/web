import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ModelCatalogDialog } from '../model-catalog-dialog'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { changeLanguage } from '@/locales/i18n'

const mocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  catalogDetail: vi.fn(),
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
  max_tokens: 200000,
  is_tools,
})
const sol = {
  name: 'gpt-6.2-sol',
  alias: [],
  model_types: ['chat', 'image2text'],
  max_tokens: 1050000,
  is_tools: false,
  providers: [{ ...offer('OpenAI', 'gpt-6.2-sol'), max_tokens: 1050000 }],
}
const glm = {
  name: 'glm-5.3',
  alias: ['zai-org/GLM-5.3'],
  model_types: ['chat'],
  max_tokens: 200000,
  is_tools: true,
  providers: [
    offer('ZHIPU-AI', 'glm-5.3', '', true),
    offer('SILICONFLOW', 'zai-org/GLM-5.3', 'cn'),
    offer('SILICONFLOW', 'zai-org/GLM-5.3', 'intl'),
    offer('Astraflow', 'glm-5.3'),
    offer('Astraflow-CN', 'glm-5.3'),
  ],
}
let root: Root, container: HTMLDivElement, client: QueryClient
let native: ReturnType<typeof stubNativeDialog>
const rowButtons = () =>
  [
    ...document.querySelectorAll<HTMLButtonElement>(
      'li > button[aria-expanded]',
    ),
  ].map((button) => button.textContent)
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
        <ModelCatalogDialog />
      </QueryClientProvider>,
    ),
  )
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Model catalog"]')!
      .click(),
  )
  await vi.waitFor(() => expect(rowButtons()).toHaveLength(2))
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
  ]) {
    await search(query)
    expect(rowButtons(), query).toEqual(['gpt-6.2-solOpenAIchat · image2text'])
  }
  await search('gpt 7')
  expect(document.body.textContent).toContain('No results')
})

it('names the matching provider spelling, the providers, and each preset in the details', async () => {
  await search('zai-org')
  expect(rowButtons()).toEqual([
    'glm-5.3zai-org/GLM-5.3ZHIPU-AI · SILICONFLOW · Astraflow +1chat',
  ])
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('li > button[aria-expanded]')!
      .click(),
  )
  await vi.waitFor(() =>
    expect(document.querySelectorAll('tbody tr')).toHaveLength(5),
  )
  expect(mocks.catalogDetail).toHaveBeenCalledWith(
    '',
    '',
    'zai-org/GLM-5.3',
    expect.anything(),
  )
  const cells = [...document.querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('td')].map((cell) => cell.textContent),
  )
  expect(cells[0]).toEqual(['ZHIPU-AI', 'glm-5.3chat', '200000', 'Yes'])
  expect(cells[2]).toEqual([
    'SILICONFLOW · International',
    'zai-org/GLM-5.3chat',
    '200000',
    'No',
  ])
})
