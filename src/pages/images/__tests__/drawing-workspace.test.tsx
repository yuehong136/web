import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { conversationAPI } from '@/api/conversation'
import { imageArtworks } from '@/api/image-artworks'
import { imageGenerations, type ImageBatch } from '@/api/image-generations'
import { modelProvidersAPI } from '@/api/llm-providers'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import {
  imageGenerationKeys,
  imageOwner,
  reconcileGallery,
} from '@/hooks/use-image-generation-request'
import { useAuthStore } from '@/stores/auth'
import { changeLanguage } from '@/locales/i18n'
import type { ImageModel } from '@/pages/images/draft'
import { keptDrawing } from '@/pages/images/drawing-draft'
import { DrawingWorkspace } from '@/pages/images/drawing-workspace'

vi.mock('@/hooks/use-llm-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-llm-request')>()),
  useFetchFactories: () => ({
    factories: [{ name: 'OpenAI' }],
    isError: false,
  }),
}))
vi.mock('@/hooks/use-document-image', () => ({
  useDocumentImageEpoch: () => 'fixture',
  useDocumentImage: (source: { fileId: string } | null) => ({
    objectUrl: source ? 'blob:' + source.fileId : undefined,
  }),
}))
vi.mock('@/components/image-editor/selection-editor', () => ({
  SelectionEditor: ({
    onClose,
    onConfirm,
  }: {
    onClose: () => void
    onConfirm: (file: File) => Promise<void>
  }) => (
    <div>
      <button type="button" onClick={onClose}>
        cancel brush
      </button>
      <button
        type="button"
        onClick={async () => {
          await onConfirm(
            new File(['brush'], 'mask.png', { type: 'image/png' }),
          )
          onClose()
        }}
      >
        apply brush
      </button>
    </div>
  ),
}))

const model: ImageModel = {
  id: 'a'.repeat(32),
  name: 'standard',
  provider_name: 'OpenAI',
  provider_id: 'p',
  instance_id: 'i',
  instance_name: 'test',
  status: 'active',
  effective_status: 'active',
  is_tools: false,
  max_tokens: 0,
  model_types: ['image_generation'],
  image_generation: {
    parameters: { size: { type: 'string' }, n: { type: 'integer' } },
    per_request: [],
    max_references: 5,
    mask_encoding: 'alpha',
  },
}
const layers: ImageModel = {
  ...model,
  id: 'b'.repeat(32),
  name: 'split',
  provider_name: 'VolcEngine',
  instance_id: 'j',
  image_generation: {
    max_references: 10,
    per_request: [],
    parameters: {
      layer_decomposition: { type: 'boolean' },
      layer_decomposition_options: {
        type: 'object',
        properties: {
          max_images: { type: 'integer', minimum: 2, maximum: 100 },
        },
      },
    },
    layer_limits: { sizes: ['1K'], max_outputs: 100, default_max_outputs: 30 },
  },
}
const file = (id: string) => ({
  id,
  url: '/api/v1/documents/runtime/' + id + '/image',
  name: 'art.png',
  size: 75,
  mime_type: 'image/png' as const,
})
const one = '1'.repeat(32),
  two = '2'.repeat(32),
  base = '3'.repeat(32),
  mask = '4'.repeat(32)
const done: ImageBatch = {
  id: 'c'.repeat(32),
  model_id: model.id,
  model_name: model.name,
  provider: model.provider_name,
  source: 'studio',
  saved: true,
  request_id: 'fixture-01',
  prompt: 'pair',
  params: { n: 2 },
  image_ids: [],
  mask_file_id: null,
  chat_id: null,
  session_id: null,
  state: 'succeeded',
  error_code: null,
  created_at: '2026-07-08T13:00:00Z',
  images: [file(one), file(two)],
}
const queued: ImageBatch = {
  ...done,
  id: 'd'.repeat(32),
  state: 'queued',
  prompt: 'job',
  params: {},
  images: [],
}
const completed: ImageBatch = {
  ...queued,
  state: 'succeeded',
  images: [file('5'.repeat(32))],
}
const uploaded = (id: string) => ({
  id,
  name: 'source.png',
  mime_type: 'image/png',
  size: 60,
  created_at: 0,
  extension: 'png',
  created_by: 'owner',
})

let client: QueryClient, root: Root, host: HTMLDivElement
function buttons(name: string) {
  return [...document.querySelectorAll('button')].filter(
    (el) => (el.getAttribute('aria-label') ?? el.textContent)?.trim() === name,
  )
}
const prompt = () => host.querySelector('textarea')!
async function click(name: string, index = 0) {
  const button = buttons(name)[index]
  expect(button, name).toBeDefined()
  expect(button.disabled, name).toBe(false)
  await act(async () => button.click())
}
async function type(value: string) {
  await act(async () => {
    const node = prompt()
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(node, value)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function settle(ready: () => boolean) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(ready()).toBe(true)
    },
    { interval: 10, timeout: 2000 },
  )
}
async function mount(
  reference: string | null = null,
  models = [model],
  items: ImageBatch[] = [done],
) {
  vi.spyOn(modelProvidersAPI, 'models').mockResolvedValue(models)
  vi.spyOn(imageGenerations, 'list').mockResolvedValue({
    items,
    next_cursor: null,
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <DrawingWorkspace reference={reference} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
  await settle(
    () =>
      !!host.querySelector('#drawing-model') &&
      !!host.querySelector('button[type=submit]:not(:disabled)'),
  )
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  vi.spyOn(imageArtworks, 'capabilities').mockResolvedValue(null)
  vi.spyOn(imageGenerations, 'submit').mockResolvedValue(queued)
  vi.spyOn(imageGenerations, 'detail').mockResolvedValue(completed)
  vi.spyOn(conversationAPI, 'uploadInfo').mockResolvedValue(uploaded(mask))
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  keptDrawing.clear()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('holds IME, Shift+Enter and repeats, then submits once and merges the observed result without another list request', async () => {
  await mount()
  expect(prompt().closest('.tide-composer .prompt-input')).toBeTruthy()
  expect(prompt().dataset.slot).toBe('input-group-control')
  await type('  job  ')
  const enter = (options: KeyboardEventInit) =>
    prompt().dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        key: 'Enter',
        ...options,
      }),
    )
  await act(async () => {
    enter({ isComposing: true })
    enter({ shiftKey: true })
    enter({ repeat: true })
    enter({ keyCode: 229 })
  })
  expect(imageGenerations.submit).not.toHaveBeenCalled()
  await act(async () => {
    enter({})
    enter({})
  })
  await settle(
    () =>
      host.textContent?.includes('job') === true &&
      !!host.querySelector('img[src="blob:' + completed.images[0].id + '"]'),
  )
  expect(imageGenerations.submit).toHaveBeenCalledOnce()
  expect(
    vi.mocked(imageGenerations.submit).mock.calls[0][0],
  ).not.toHaveProperty('artwork_context')
  expect(imageGenerations.submit).toHaveBeenCalledWith(
    expect.objectContaining({
      model_id: model.id,
      prompt: 'job',
      image_ids: [],
      params: {},
      source: 'studio',
    }),
  )
  expect(imageGenerations.list).toHaveBeenCalledOnce()
  expect(imageGenerations.detail).toHaveBeenCalledOnce()
  expect(imageGenerations.detail).toHaveBeenCalledWith(
    queued.id,
    expect.any(AbortSignal),
  )
  expect(host.querySelectorAll('article')).toHaveLength(3)
})

it('edits the second candidate, restores the exact prior draft and cancels a brush without triggering a generation', async () => {
  await mount(base)
  await type('before')
  await click('局部重绘', 1)
  await settle(() => buttons('cancel brush').length === 1)
  await click('cancel brush')
  expect(prompt().value).toBe('before')
  await click('改这张', 1)
  expect(prompt().value).toBe('')
  expect(host.querySelector('fieldset img')?.getAttribute('src')).toBe(
    'blob:' + two,
  )
  await click('恢复上一份草稿')
  expect(prompt().value).toBe('before')
  expect(host.querySelector('fieldset img')?.getAttribute('src')).toBe(
    'blob:' + base,
  )
  expect(conversationAPI.uploadInfo).not.toHaveBeenCalled()
  expect(imageGenerations.submit).not.toHaveBeenCalled()
})

it('keeps an applied mask on append, requires confirmation on a new base and restores the original order and mask', async () => {
  await mount()
  await click('局部重绘', 1)
  await settle(() => buttons('apply brush').length === 1)
  await click('apply brush')
  await click('追加参考', 0)
  await type('selected edit')
  const order = () =>
    [...host.querySelectorAll('fieldset img')].map((node) =>
      node.getAttribute('src'),
    )
  expect(order()).toEqual(['blob:' + two, 'blob:' + one])
  await click('将图片 2 前移')
  expect(order()).toEqual(['blob:' + two, 'blob:' + one])
  await click('更换底图')
  expect(order()).toEqual(['blob:' + one, 'blob:' + two])
  expect(buttons('修改选区')).toHaveLength(0)
  await click('恢复上一份草稿')
  expect(order()).toEqual(['blob:' + two, 'blob:' + one])
  expect(buttons('修改选区')).toHaveLength(1)
  expect(imageGenerations.submit).not.toHaveBeenCalled()
  await click('生成新版本')
  expect(imageGenerations.submit).toHaveBeenCalledWith(
    expect.objectContaining({
      image_ids: [two, one],
      mask_file_id: mask,
      prompt: 'selected edit',
    }),
  )
})

it('reserves failed paste slots until retry so a later reference cannot become the base', async () => {
  await mount()
  vi.mocked(conversationAPI.uploadInfo)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(uploaded(two))
    .mockResolvedValueOnce(uploaded(one))
  const files = ['a', 'b'].map(
    (name) => new File([name], name + '.png', { type: 'image/png' }),
  )
  const paste = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(paste, 'clipboardData', { value: { files } })
  await act(async () => prompt().dispatchEvent(paste))
  expect(paste.defaultPrevented).toBe(true)
  expect(host.querySelector('fieldset img')).toBeNull()
  expect(
    host.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled,
  ).toBe(true)
  await click('重试')
  expect(conversationAPI.uploadInfo).toHaveBeenCalledTimes(3)
  expect(
    vi.mocked(conversationAPI.uploadInfo).mock.calls.map(([file]) => file.name),
  ).toEqual(['a.png', 'b.png', 'a.png'])
  expect(
    [...host.querySelectorAll('fieldset img')].map((n) =>
      n.getAttribute('src'),
    ),
  ).toEqual(['blob:' + one, 'blob:' + two])
  expect(imageGenerations.submit).not.toHaveBeenCalled()
})

it('gates a reused split behind its actual output budget, including cancel and confirm', async () => {
  vi.mocked(imageArtworks.capabilities).mockResolvedValue({
    enabled: true,
    write: true,
    compose: true,
    fonts: [],
    max_manifest_bytes: 262144,
    schema_versions: [1],
    render_formats: ['png'],
  })
  const prior: ImageBatch = {
    ...done,
    model_id: layers.id,
    model_name: layers.name,
    provider: layers.provider_name,
    prompt: '',
    image_ids: [base],
    params: {
      layer_decomposition: true,
      layer_decomposition_options: { max_images: 3 },
    },
  }
  await mount(null, [layers], [prior])
  expect(host.querySelectorAll('article')).toHaveLength(1)
  await click('复用设置')
  await act(async () =>
    host.querySelector<HTMLButtonElement>('button[type=submit]')!.click(),
  )
  expect(document.querySelector('[role=alertdialog]')?.textContent).toContain(
    '最多输出 3 张',
  )
  await click('取消')
  expect(imageGenerations.submit).not.toHaveBeenCalled()
  await act(async () =>
    host.querySelector<HTMLButtonElement>('button[type=submit]')!.click(),
  )
  const confirm = document.querySelector<HTMLButtonElement>(
    '[role=alertdialog] button:last-child',
  )!
  await act(async () => confirm.click())
  expect(imageGenerations.submit).toHaveBeenCalledOnce()
  expect(imageGenerations.submit).toHaveBeenCalledWith(
    expect.objectContaining({
      image_ids: [base],
      params: prior.params,
      prompt: '',
      artwork_context: expect.objectContaining({
        operation: 'split',
        parent_version_id: null,
      }),
    }),
  )
})

it('updates gallery dates and times on a language change without remounting the artwork or draft', async () => {
  await mount()
  await type('kept')
  const first = host.querySelector('article')
  const date = new Date(done.created_at)
  try {
    await act(async () => {
      await changeLanguage('en-US')
    })
    expect(host.querySelector('h3')?.textContent).toBe(
      date.toLocaleDateString('en-US', { dateStyle: 'medium' }),
    )
    expect(host.querySelector('time')?.textContent).toBe(
      date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    )
    expect(host.querySelector('article')).toBe(first)
    expect(prompt().value).toBe('kept')
    expect(imageGenerations.submit).not.toHaveBeenCalled()
  } finally {
    await act(async () => {
      await changeLanguage('zh-CN')
    })
  }
})

it('loads a filtered model catalog on demand without changing the connected model or the draft', async () => {
  const native = stubNativeDialog()
  try {
    const read = vi.spyOn(modelProvidersAPI, 'catalog').mockResolvedValue([
      {
        name: 'studio-image-example',
        alias: [],
        model_types: ['image_generation'],
      },
      { name: 'text-only-example', alias: [], model_types: ['chat'] },
    ])
    await mount()
    await type('kept')
    expect(read).not.toHaveBeenCalled()
    await click('生图模型目录')
    await act(() => vi.dynamicImportSettled())
    const rows = () => document.querySelector('dialog ul')?.textContent ?? ''
    await settle(() => rows().includes('studio-image-example'))
    expect(rows()).not.toContain('text-only-example')
    expect(read).toHaveBeenCalledOnce()
    await act(async () =>
      document
        .querySelector('dialog')!
        .dispatchEvent(new Event('cancel', { cancelable: true })),
    )
    expect(prompt().value).toBe('kept')
    expect(host.querySelector('#drawing-model')?.textContent).toContain(
      model.name,
    )
    expect(imageGenerations.submit).not.toHaveBeenCalled()
  } finally {
    native.restore()
  }
})

it('opens usage only on demand and refreshes a missing or partial cost without replaying a paid operation', async () => {
  const report = {
    batch_id: done.id,
    requests: 1,
    successful: 0,
    generated_images: 0,
    unknown_costs: 1,
    cost_usd: null,
  }
  const read = vi
    .spyOn(imageGenerations, 'usage')
    .mockResolvedValueOnce(report)
    .mockResolvedValueOnce({
      ...report,
      requests: 2,
      successful: 1,
      generated_images: 2,
      cost_usd: 0.125,
    })
    .mockRejectedValueOnce(new Error('private'))
  await mount(
    null,
    [model],
    [{ ...done, state: 'unknown', error_code: 'outcome_unknown', images: [] }],
  )
  await type('preserved')
  expect(read).not.toHaveBeenCalled()
  await click('本次生图用量')
  const reportText = () =>
    document.querySelector('[role="dialog"]')?.textContent ?? ''
  await settle(() => reportText().includes('金额未知'))
  expect(read).toHaveBeenCalledWith(done.id, expect.any(AbortSignal))
  expect(reportText()).not.toContain('0.00')
  await click('刷新')
  await settle(
    () => reportText().includes('0.125') && reportText().includes('另有 1 次'),
  )
  await click('刷新')
  await settle(() => reportText().includes('暂时无法获取本次用量'))
  expect(reportText()).not.toContain('private')
  await click('关闭')
  expect(prompt().value).toBe('preserved')
  expect(read).toHaveBeenCalledTimes(3)
  expect(imageGenerations.submit).not.toHaveBeenCalled()
  expect(imageGenerations.list).toHaveBeenCalledOnce()
})

it('quotes unpriced Ark layers separately from the original ledger and falls back to CNY offline', async () => {
  const estimate = {
    requests: 1,
    input_cny: 0.05,
    output_cny: 0.39,
    cost_cny: 0.44,
    cost_usd: null,
  }
  const report = {
    batch_id: done.id,
    requests: 1,
    successful: 1,
    generated_images: 3,
    unknown_costs: 1,
    cost_usd: null,
    estimate,
  }
  vi.spyOn(imageGenerations, 'usage')
    .mockResolvedValueOnce(report)
    .mockResolvedValueOnce({
      ...report,
      estimate: { ...estimate, cost_usd: 0.062857144 },
    })
  await mount(null, [layers])
  await click('本次生图用量')
  const text = () => document.querySelector('[role="dialog"]')?.textContent
  await settle(() => !!text()?.includes('0.44'))
  expect(text()).toMatch(/火山方舟公开价.*输入.*0\.05.*输出.*0\.39/)
  expect(text()).not.toMatch(/金额未知|LiteLLM|USD/)
  await click('刷新')
  await settle(() => !!text()?.includes('0.062857144'))
  expect(text()).toMatch(/同笔用量.*LiteLLM.*USD/)
  expect(imageGenerations.submit).not.toHaveBeenCalled()
})

it('bounds gallery polling by tenant and user, preserves cursor pages and ignores removed or terminal rows', () => {
  const owner = (tenant: string, user: string) =>
    imageOwner({
      ...useAuthStore.getState(),
      user: { id: user },
      tenant: { id: tenant },
    } as ReturnType<typeof useAuthStore.getState>)
  expect(imageGenerationKeys.gallery(owner('t1', 'u'))).not.toEqual(
    imageGenerationKeys.gallery(owner('t2', 'u')),
  )
  expect(imageGenerationKeys.detail(owner('t1', 'u'), queued.id)).not.toEqual(
    imageGenerationKeys.detail(owner('t1', 'v'), queued.id),
  )
  const history = {
    pageParams: [undefined, 'earlier'],
    pages: [
      { items: [done], next_cursor: 'earlier' },
      { items: [queued], next_cursor: null },
    ],
  }
  const updated = reconcileGallery(history, [completed])!
  expect(updated.pageParams).toBe(history.pageParams)
  expect(updated.pages[1].items[0]).toBe(completed)
  expect(reconcileGallery(updated, [queued])).toBe(updated)
  expect(reconcileGallery(updated, [{ ...completed, id: 'gone' }])).toBe(
    updated,
  )
  expect(
    reconcileGallery(
      updated,
      [{ ...queued, id: 'new' }],
      true,
    )?.pages[0].items.map((item) => item.id),
  ).toEqual(['new', done.id])
})
