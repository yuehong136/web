import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { projectTenantModels } from '@/api/llm'
import type { TenantModel } from '@/api/llm-provider-types'
import { ChatModelSelector } from '@/components/chat/ChatModelSelector'
import { ModelRowActions } from '@/pages/settings/model-providers/components/model-row-actions'
import { ModelCapabilities } from '../model-capabilities'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { modelOptions, modelSelectOption } from '../model-select-options'
import {
  ProviderIcon,
  getProviderIconName,
  getProviderIconPath,
  getProviderIcon,
  resolveProviderLogo,
} from '@/components/ui/provider-icon'
import { ModelSelect } from '../model-select'
import { RerankModelSelector } from '@/components/knowledge/RerankModelSelector'
import { SkillModelSelect } from '@/pages/skills/skill-model-select'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AvailableModels } from '@/pages/settings/model-providers/components/available-models'
import { llmKeys } from '@/hooks/use-llm-request'
import { IconMap } from '@/stores/model'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'

/** A provider logo: our image, or a single-colour mark drawn as a mask. */
const LOGO = '[data-slot="provider-logo-mask"], img'

const fixtureId = (index: number) => index.toString(16).padStart(32, 'a')
const tenantModel = (index: number, instance: string): TenantModel => ({
  id: fixtureId(index),
  name: 'same-model',
  provider_id: 'p',
  provider_name: 'DeepSeek',
  instance_id: instance,
  instance_name: instance,
  model_types: ['chat', 'image2text'],
  status: 'active',
  effective_status: 'active',
  is_tools: true,
  max_tokens: 0,
})
let root: Root, container: HTMLDivElement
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
  Element.prototype.scrollIntoView = vi.fn()
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('renders bundled provider logos as images', async () => {
  await act(async () => root.render(<ProviderIcon provider="BAAI" />))
  const logo = container.querySelector<HTMLImageElement>('img[alt="BAAI"]')
  expect(logo?.getAttribute('src')).toContain('baai.svg')
  expect(container.querySelector('use')).toBeNull()
})
it('resolves every mapped provider to an existing logo file in both themes', () => {
  // The iconfont sprite is gone: each IconMap entry must reach our own artwork or
  // an @lobehub mark, never the generic fallback.
  expect(existsSync(path.resolve('public/iconfont.js'))).toBe(false)
  for (const provider of Object.keys(IconMap)) {
    for (const dark of [false, true]) {
      const label = `${provider}, dark=${dark}`
      const source = resolveProviderLogo(provider, dark)
      expect(source, label).not.toBeNull()
      expect(['image', 'mask'], label).toContain(source!.kind)
      if (provider === 'LocalAI') {
        const file = readFileSync('src/assets/images/local-ai.jpg')
        expect(file.subarray(0, 3).toString('hex')).toBe('ffd8ff')
        expect(file.subarray(-2).toString('hex')).toBe('ffd9')
        continue
      }
      if (provider === 'OpenDataLoader') {
        const file = readFileSync('src/assets/images/opendataloader.webp')
        expect(file.subarray(0, 4).toString()).toBe('RIFF')
        expect(file.subarray(8, 12).toString()).toBe('WEBP')
        continue
      }
      const url = source!.url
      const separator = url.indexOf(',')
      const file = url.startsWith('data:')
        ? null
        : path.resolve(`.${url.replace(/[?#].*$/, '')}`)
      if (file) expect(existsSync(file), `${label}: ${url}`).toBe(true)
      const xml = file
        ? readFileSync(file, 'utf8')
        : url.slice(0, separator).endsWith(';base64')
          ? Buffer.from(url.slice(separator + 1), 'base64').toString('utf8')
          : decodeURIComponent(url.slice(separator + 1))
      const doc = new DOMParser().parseFromString(xml, 'image/svg+xml')
      expect(doc.querySelector('parsererror'), `${label} SVG syntax`).toBeNull()
    }
  }
})
it.each(['Astraflow', 'Astraflow-CN', 'FuturMix', 'Grok', 'Jiekou.AI'])(
  'renders the upstream logo for %s',
  async (provider) => {
    await act(async () => root.render(<ProviderIcon provider={provider} />))
    expect(container.querySelector('img')?.getAttribute('alt')).toBe(provider)
    expect(container.querySelector('svg.lucide-boxes')).toBeNull()
  },
)
it('uses the official OpenDataLoader image in both component entry points', async () => {
  const url = getProviderIconPath('OpenDataLoader')
  expect(url).toBeTruthy()
  expect(getProviderIconPath('OpenDataLoader', true)).toBe(url)
  for (const icon of [
    <ProviderIcon provider="OpenDataLoader" key="component" />,
    getProviderIcon('OpenDataLoader'),
  ]) {
    await act(async () => root.render(icon))
    expect(container.querySelector('img')?.getAttribute('src')).toBe(url)
    expect(container.querySelector('svg.lucide-boxes, use')).toBeNull()
  }
})
it('uses the correct assets for provider aliases and theme variants', () => {
  expect(getProviderIconName('Jiekou.AI', false)).toBe('jiekouai-bright')
  expect(getProviderIconName('Jiekou.AI', true)).toBe('jiekouai-dark')
  expect(getProviderIconPath('Jiekou.AI', false)).not.toBe(
    getProviderIconPath('Jiekou.AI', true),
  )
  expect(getProviderIconPath('Astraflow-CN')).toBe(
    getProviderIconPath('Astraflow'),
  )
  expect(getProviderIconName('siliconflow_intl')).toBe('siliconflow')
  expect(getProviderIconName('MinerU.Net', false)).toBe('mineru-bright')
  expect(getProviderIconName('MinerU.Net', true)).toBe('mineru-dark')
  expect(getProviderIconPath('MinerU.Net', false)).toBe(
    getProviderIconPath('MinerU', false),
  )
  expect(getProviderIconPath('MinerU.Net', true)).not.toBe(
    getProviderIconPath('MinerU.Net', false),
  )
})
it('keeps an explicit fallback on image failure and recovers when the resource changes', async () => {
  await act(async () => root.render(<ProviderIcon provider="Astraflow" />))
  await act(async () =>
    container.querySelector('img')!.dispatchEvent(new Event('error')),
  )
  expect(container.querySelector('img')).toBeNull()
  expect(container.querySelector('svg.lucide-boxes')).not.toBeNull()
  await act(async () => root.render(<ProviderIcon provider="FuturMix" />))
  expect(container.querySelector('img')?.getAttribute('alt')).toBe('FuturMix')
})
async function renderPicker(
  value = fixtureId(102),
  onSelect = vi.fn(),
  variant: 'default' | 'compact' | 'minimal' = 'compact',
) {
  const models = projectTenantModels([
    tenantModel(102, 'primary'),
    tenantModel(103, 'backup'),
  ])
  await act(async () =>
    root.render(
      <MemoryRouter>
        <ChatModelSelector
          models={models}
          selectedModelName={value}
          onSelect={onSelect}
          variant={variant}
        />
      </MemoryRouter>,
    ),
  )
  return { onSelect, models }
}
async function open() {
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')!
      .click(),
  )
}
async function search(query: string) {
  const input = document.querySelector<HTMLInputElement>(
    'input[role="combobox"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, query)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
it.each(['default', 'compact', 'minimal'] as const)(
  'keeps provider logos and readable model identities in the %s trigger and menu',
  async (variant) => {
    const { onSelect } = await renderPicker(fixtureId(102), vi.fn(), variant)
    const trigger = container.querySelector<HTMLButtonElement>(
      '[aria-haspopup="dialog"]',
    )!
    expect(trigger.textContent).toBe('same-model · primary')
    expect(trigger.querySelector(LOGO)).not.toBeNull()
    await open()
    const candidates = document.querySelectorAll('[role="option"]')
    expect(candidates).toHaveLength(2)
    expect(candidates[0].textContent).toContain('Vision')
    expect(candidates[0].textContent).toContain('Tool calling')
    expect(candidates[0].querySelector(LOGO)).not.toBeNull()
    await act(async () => (candidates[1] as HTMLElement).click())
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(fixtureId(103))
  },
)
it('searches model names, providers and connection names without submitting presentation text', async () => {
  const { onSelect } = await renderPicker()
  await open()
  for (const query of ['same-model', 'DeepSeek']) {
    await search(query)
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
  }
  await search('backup')
  const candidates = document.querySelectorAll('[role="option"]')
  expect(candidates).toHaveLength(1)
  expect(candidates[0].getAttribute('data-value')).toBe(fixtureId(103))
  await act(async () => (candidates[0] as HTMLElement).click())
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(fixtureId(103))
})
it('keeps unavailable references visible and disabled without choosing a fallback', async () => {
  const { onSelect } = await renderPicker('missing@DeepSeek')
  expect(container.textContent).toContain('missing · Unavailable')
  await open()
  const missing = document.querySelector('[data-value="missing@DeepSeek"]')!
  expect(missing.getAttribute('aria-disabled')).toBe('true')
  await act(async () => (missing as HTMLElement).click())
  expect(onSelect).not.toHaveBeenCalled()
})
it('offers a keyboard-focusable clear action outside the model trigger', async () => {
  const rows = projectTenantModels([tenantModel(102, 'default')])
  const onChange = vi.fn()
  await act(async () =>
    root.render(
      <SelectWithSearch
        value={fixtureId(102)}
        options={[
          {
            label: 'DeepSeek',
            options: [modelSelectOption(rows.DeepSeek.llm[0], 'DeepSeek')],
          },
        ]}
        onChange={onChange}
        allowClear
      />,
    ),
  )
  const clear = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Clear"]',
  )!
  expect(clear).not.toBeNull()
  expect(clear.closest('[role="combobox"]')).toBeNull()
  await act(async () => clear.click())
  expect(onChange).toHaveBeenCalledExactlyOnceWith('')
  expect(document.querySelector('[data-command]')).toBeNull()
})
it('localizes capabilities, moves IDs into details and preserves toggle/removal callbacks', async () => {
  await setProductLanguage('zh-CN')
  const client = new QueryClient()
  const model: TenantModel = {
    ...tenantModel(42, 'default'),
    model_types: ['chat', 'image2text', 'rerank', 'ocr', 'speech2text'],
  }
  const onToggle = vi.fn(),
    onRemove = vi.fn()
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelCapabilities
          types={model.model_types}
          tools={model.is_tools}
          visibleTypes={3}
        />
        <ModelRowActions
          model={model}
          pending={false}
          onToggle={onToggle}
          onRemove={onRemove}
        />
      </QueryClientProvider>,
    ),
  )
  expect(container.textContent).toContain('对话')
  expect(container.textContent).toContain('视觉理解')
  expect(container.textContent).toContain('工具调用')
  expect(container.textContent).not.toContain(fixtureId(42))
  const overflow =
    container.querySelector<HTMLSpanElement>('span[tabindex="0"]')!
  await act(async () => overflow.focus())
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(
    '文字识别\n语音识别',
  )
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[role="switch"]')!.click(),
  )
  expect(onToggle).toHaveBeenCalledExactlyOnceWith(false)
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>(
        'button[aria-label="same-model 的操作"]',
      )!
      .click(),
  )
  expect(document.body.textContent).toContain(`模型 ID：${fixtureId(42)}`)
  const remove = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
  ).find((el) => el.textContent === '删除')!
  await act(async () => remove.click())
  expect(onRemove).toHaveBeenCalledOnce()
})

it('distinguishes loading, failed inventory and a confirmed missing opaque reference', async () => {
  const onChange = vi.fn(),
    retry = vi.fn()
  const props = { value: fixtureId(56), options: [], onChange, onRetry: retry }
  await act(async () => root.render(<ModelSelect {...props} loading />))
  expect(
    container.querySelector('output[aria-live=polite]')?.textContent,
  ).toContain('Loading models')
  expect(container.textContent).not.toContain(fixtureId(56))
  expect(container.textContent).not.toContain('Unavailable')
  await act(async () => root.render(<ModelSelect {...props} error />))
  expect(container.querySelector('[role=alert]')?.textContent).toContain(
    'Availability could not be confirmed',
  )
  expect(container.textContent).not.toContain('Unavailable')
  expect(
    container.querySelector<HTMLButtonElement>('[role=combobox]')?.disabled,
  ).toBe(true)
  await act(async () =>
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent === 'Retry')!
      .click(),
  )
  expect(retry).toHaveBeenCalledOnce()
  await act(async () => root.render(<ModelSelect {...props} />))
  expect(container.textContent).toContain('Saved model · Unavailable')
  expect(container.textContent).not.toContain(fixtureId(56))
  expect(onChange).not.toHaveBeenCalled()
})
it('keeps identity and the provider logo through failure, retry and successful recovery', async () => {
  const data = projectTenantModels([tenantModel(56, 'default')])
  const props = {
    ...modelOptions(data, ['chat']),
    value: fixtureId(56),
    onChange: vi.fn(),
  }
  await act(async () => root.render(<ModelSelect {...props} error />))
  expect(container.querySelector('[role=combobox]')?.textContent).toBe(
    'same-model',
  )
  expect(container.querySelector(`[role=combobox] :is(${LOGO})`)).not.toBeNull()
  expect(container.textContent).not.toContain('Unavailable')
  await act(async () => root.render(<ModelSelect {...props} loading />))
  expect(container.querySelector('[role=combobox]')?.textContent).toBe(
    'same-model',
  )
  await act(async () => root.render(<ModelSelect {...props} />))
  expect(
    container.querySelector<HTMLButtonElement>('[role=combobox]')?.disabled,
  ).toBe(false)
  expect(props.onChange).not.toHaveBeenCalled()
})
it('shows disabled saved models by name and logo without enabling them', async () => {
  const data = projectTenantModels([
    { ...tenantModel(56, 'default'), effective_status: 'inactive' },
  ])
  const onChange = vi.fn()
  await act(async () =>
    root.render(
      <ModelSelect
        {...modelOptions(data, ['chat'])}
        value={fixtureId(56)}
        onChange={onChange}
      />,
    ),
  )
  expect(container.textContent).toContain('same-model · Unavailable')
  expect(container.textContent).not.toContain(fixtureId(56))
  expect(container.querySelector(`[role=combobox] :is(${LOGO})`)).not.toBeNull()
  await open()
  expect(
    document
      .querySelector(`[data-value="${fixtureId(56)}"]`)
      ?.getAttribute('aria-disabled'),
  ).toBe('true')
  expect(onChange).not.toHaveBeenCalled()
})
it('uses tenant IDs as rerank values while showing names and provider logos', async () => {
  const onSelect = vi.fn()
  await act(async () =>
    root.render(
      <RerankModelSelector
        models={[
          {
            id: fixtureId(56),
            llm_name: 'rerank-v3',
            fid: 'DeepSeek',
            mdl_type: 'rerank',
            available: true,
          },
        ]}
        selectedModelId={fixtureId(56)}
        onSelect={onSelect}
      />,
    ),
  )
  expect(container.querySelector('[role=combobox]')?.textContent).toBe(
    'rerank-v3',
  )
  expect(container.querySelector(`[role=combobox] :is(${LOGO})`)).not.toBeNull()
  expect(onSelect).not.toHaveBeenCalled()
})
it('does not mislabel failed Skill model inventory as unavailable and preserves its reference', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(
    llmKeys.myLLMs(),
    projectTenantModels([
      {
        ...tenantModel(56, 'default'),
        name: 'embedding-3',
        model_types: ['embedding'],
      },
    ]),
  )
  const retry = vi.fn(),
    onChange = vi.fn()
  const render = async (failed: boolean) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <SkillModelSelect
            label="Embedding"
            value={fixtureId(56)}
            type="embedding"
            query={{
              isError: failed,
              isPending: false,
              refetch: retry,
              data: failed
                ? undefined
                : {
                    models: [
                      {
                        id: fixtureId(56),
                        name: 'embedding-3',
                        provider: 'DeepSeek',
                        type: 'embedding',
                        max_tokens: 0,
                        available: false,
                        reason: 'disabled',
                      },
                    ],
                  },
            }}
            onChange={onChange}
          />
        </QueryClientProvider>,
      ),
    )
  await render(true)
  expect(container.querySelector('[role=combobox]')?.textContent).toBe(
    'embedding-3',
  )
  expect(container.querySelector(`[role=combobox] :is(${LOGO})`)).not.toBeNull()
  expect(container.textContent).not.toContain('Unavailable')
  expect(container.textContent).not.toContain(fixtureId(56))
  await render(false)
  expect(container.textContent).toContain('embedding-3 · Unavailable')
  expect(onChange).not.toHaveBeenCalled()
  await act(async () => root.render(null))
  client.clear()
})

it('combines provider capabilities, toggles each filter, and preserves search when clearing tags', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  const providers = [
    { id: 'a', name: 'OpenAI', tags: 'chat,image2text', logo: '' },
    { id: 'b', name: 'DeepSeek', tags: 'chat', logo: '' },
    { id: 'c', name: 'Vision provider', tags: 'image2text', logo: '' },
    { id: 'd', name: 'Embedding provider', tags: 'embedding', logo: '' },
  ]
  client.setQueryData(llmKeys.factories(), providers)
  client.setQueryData(llmKeys.myLLMs(), {})
  const onAdd = vi.fn()
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <AvailableModels handleAddModel={onAdd} />
      </QueryClientProvider>,
    ),
  )
  // One SettingRow per provider; its add button is named after it.
  const names = () =>
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[data-slot="setting-row"] button[aria-label^="Add "]',
      ),
    ].map((el) => el.getAttribute('aria-label')!.slice('Add '.length))
  const filter = (name: string) =>
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        'fieldset[aria-label="Filter by model capabilities"] button',
      ),
    ].find((el) => el.textContent?.trim().replace(/\s+\d+$/, '') === name)!
  expect(names()).toEqual(providers.map((provider) => provider.name))
  expect(filter('Chat').textContent?.trim()).toMatch(/Chat\s+2$/)
  await act(async () => filter('Chat').click())
  await act(async () => filter('Vision').click())
  expect(filter('Chat').getAttribute('aria-pressed')).toBe('true')
  expect(filter('Vision').getAttribute('aria-pressed')).toBe('true')
  expect(names()).toEqual(['OpenAI'])
  await act(async () => filter('Chat').click())
  expect(names()).toEqual(['OpenAI', 'Vision provider'])
  await act(async () => filter('Vision').click())
  expect(filter('All').getAttribute('aria-pressed')).toBe('true')
  expect(names()).toHaveLength(4)
  const search = container.querySelector<HTMLInputElement>(
    'input[aria-label="Search model providers"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search, 'deep')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(names()).toEqual(['DeepSeek'])
  await act(async () => filter('Vision').click())
  expect(names()).toEqual([])
  await act(async () => filter('All').click())
  expect(names()).toEqual(['DeepSeek'])
  expect(search.value).toBe('deep')
  expect(onAdd).not.toHaveBeenCalled()
  await act(async () => root.render(null))
  client.clear()
})

it('does not select an empty model id or alias when a grouped picker is cleared', async () => {
  const onChange = vi.fn()
  const model = { value: '0', aliases: [''], label: 'Vision' }
  const render = async (value: string) =>
    act(async () =>
      root.render(
        <ModelSelect
          options={[
            { label: 'Missing', value: '' },
            {
              label: 'Provider',
              options: [{ label: 'Blank', value: '' }, model],
            },
          ]}
          value={value}
          placeholder="Choose a model"
          onChange={onChange}
          allowClear
        />,
      ),
    )
  await render('')
  expect(container.textContent).toBe('Choose a model')
  await open()
  expect(document.querySelector('[data-value=""]')).toBeNull()
  await act(async () =>
    document.querySelector<HTMLElement>('[data-value="0"]')!.click(),
  )
  expect(onChange).toHaveBeenCalledExactlyOnceWith('0')
  await render('0')
  expect(container.textContent).toBe('Vision')
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('button[aria-label="Clear"]')!
      .click(),
  )
  expect(onChange).toHaveBeenLastCalledWith('')
  await render('')
  expect(container.textContent).toBe('Choose a model')
})

it('shows legacy quantized names for the saved instance and emits only the new registration id on an explicit switch', async () => {
  const name = 'org/model@sha@q8_0'
  const data = projectTenantModels([
    { ...tenantModel(80, 'lmstudio'), name },
    { ...tenantModel(81, 'CI'), name },
  ])
  const onChange = vi.fn()
  for (const reference of [
    name + '@DeepSeek#lmstudio',
    name + '@lmstudio@DeepSeek',
  ]) {
    await act(async () =>
      root.render(
        <ModelSelect
          {...modelOptions(data, ['chat'])}
          value={reference}
          onChange={onChange}
        />,
      ),
    )
    expect(container.textContent).toContain(name)
    expect(container.textContent).toContain('lmstudio')
    expect(container.textContent).not.toContain('Unavailable')
    expect(onChange).not.toHaveBeenCalled()
  }
  await open()
  await search('CI')
  const options = document.querySelectorAll<HTMLElement>('[role="option"]')
  expect(options).toHaveLength(1)
  await act(async () => options[0].click())
  expect(onChange).toHaveBeenCalledExactlyOnceWith(fixtureId(81))
})

it('does not silently select an alias shared by an inactive instance and an active model containing @', async () => {
  const data = projectTenantModels([
    { ...tenantModel(82, 'default'), name: 'embed@q8' },
    { ...tenantModel(83, 'q8'), name: 'embed', effective_status: 'inactive' },
  ])
  const onChange = vi.fn()
  await act(async () =>
    root.render(
      <ModelSelect
        {...modelOptions(data, ['chat'])}
        value="embed@q8@DeepSeek"
        onChange={onChange}
      />,
    ),
  )
  expect(container.textContent).toContain('Unavailable')
  expect(onChange).not.toHaveBeenCalled()
})
