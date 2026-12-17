import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createInstance } from 'i18next'
import { useForm, type FieldValues } from 'react-hook-form'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Form } from '@/components/ui/form'
import zhFlow from '@/locales/zh-CN/flow'
import type { MyLLMProvider } from '@/stores/model'
import ImageGenerationToolForm from '..'

const DESCRIBED = 'a'.repeat(32)
const BARE = 'b'.repeat(32)
const SEEDREAM = 'd'.repeat(32)
const myLLMs: MyLLMProvider = {
  OpenAI: {
    tags: 'image_generation',
    llm: [
      {
        reference: DESCRIBED,
        name: 'gpt-image',
        type: 'image_generation',
        used_token: 0,
        image_generation: {
          parameters: {
            size: { type: 'string', examples: ['auto', '1024x1024'] },
            background: { type: 'string', enum: ['auto', 'transparent'] },
            n: { type: 'integer', minimum: 1, maximum: 10 },
            // Two parameters this app has no words for: one the driver
            // describes, one it does not.
            vendor_knob: {
              type: 'integer',
              description: 'What the vendor says this does.',
            },
            bare_knob: { type: 'string' },
            watermark: { type: 'boolean' },
            safety_identifier: { type: 'string', maxLength: 64 },
            layer_decomposition: { type: 'boolean' },
            layer_decomposition_options: {
              type: 'object',
              properties: {
                max_images: { type: 'integer', minimum: 2, maximum: 100 },
                text_recognition: { type: 'boolean' },
              },
            },
          },
          per_request: ['size', 'background'],
          per_request_unless: ['layer_decomposition'],
        },
      },
      // A model whose provider has no driver yet lists nothing to set.
      {
        reference: BARE,
        name: 'other',
        type: 'image_generation',
        used_token: 0,
      },
    ],
  },
  VolcEngine: {
    tags: 'image_generation',
    llm: [
      {
        reference: SEEDREAM,
        name: 'doubao-seedream',
        type: 'image_generation',
        used_token: 0,
        image_generation: {
          parameters: {
            size: { type: 'string', description: 'Its sizes, in English.' },
            watermark: { type: 'boolean' },
            optimize_prompt_options: {
              type: 'object',
              properties: { mode: { type: 'string', enum: ['standard'] } },
            },
          },
          per_request: ['size'],
        },
      },
    ],
  },
}
let initial: FieldValues = {}
let values: FieldValues = {}

vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs }),
  useLLMGroupedOptionsByTypes: () => ({
    options: [],
    knownOptions: [],
    isLoading: false,
    isError: false,
    refetch: () => undefined,
  }),
}))
vi.mock('@/components/models/model-select', () => ({
  ModelSelect: () => null,
}))
vi.mock('@/components/ui/select-with-search', () => ({
  SelectWithSearch: ({
    id,
    value,
    onChange,
    options,
    allowClear,
  }: {
    id?: string
    value: string
    onChange: (value: string) => void
    options: { value: string; label: string }[]
    allowClear?: boolean
  }) => (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {allowClear ? <option value="" /> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}))
// The tool's own values stand in for the node the real wrapper reads and saves.
vi.mock('../../tool-config-form', () => ({
  ToolConfigForm: ({ children }: { children: React.ReactNode }) => {
    const form = useForm<FieldValues>({ defaultValues: initial })
    values = form.watch()
    return <Form {...form}>{children}</Form>
  },
}))

const i18n = createInstance()
let container: HTMLDivElement
let root: Root
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await i18n.init({
    lng: 'zh-CN',
    resources: { 'zh-CN': { translation: zhFlow } },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function mount(form: FieldValues) {
  initial = form
  await act(async () =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <ImageGenerationToolForm />
      </I18nextProvider>,
    ),
  )
}
function labels() {
  return [...container.querySelectorAll('label')].map(
    (label) => label.textContent,
  )
}
function control<T extends HTMLElement>(text: string) {
  const label = [...container.querySelectorAll('label')].find(
    (node) => node.textContent === text,
  )!
  expect(label).toBeDefined()
  return document.getElementById(label.htmlFor) as T
}
async function change(
  element: HTMLInputElement | HTMLSelectElement,
  value: string,
) {
  const prototype =
    element instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : HTMLSelectElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(
      element,
      value,
    )
    element.dispatchEvent(
      new Event(element instanceof HTMLInputElement ? 'input' : 'change', {
        bubbles: true,
      }),
    )
  })
}

it('offers the parameters the selected model lists, each as its schema says', async () => {
  await mount({ llm_id: DESCRIBED, params: { size: '1024x1024' } })

  // A parameter without a translation still shows, under its own name.
  expect(labels()).toEqual([
    '生图模型',
    '尺寸',
    '背景',
    '张数',
    'vendor_knob',
    'bare_knob',
    '水印',
    '终端用户标识',
    '图层拆分',
    '最多图片数',
    '识别文字',
  ])

  const size = control<HTMLInputElement>('尺寸')
  expect(size.value).toBe('1024x1024')
  // The usual sizes are suggestions: any other size can still be typed.
  const suggestions = document.getElementById(size.getAttribute('list')!)!
  expect(
    [...suggestions.querySelectorAll('option')].map((option) => option.value),
  ).toEqual(['auto', '1024x1024'])
  await change(size, '2048x1152')
  expect(values.params.size).toBe('2048x1152')

  const background = control<HTMLSelectElement>('背景')
  expect([...background.options].map((option) => option.value)).toEqual([
    '',
    'auto',
    'transparent',
  ])
  await change(background, 'transparent')
  expect(values.params.background).toBe('transparent')
  await change(background, '')
  expect(values.params.background).toBe('')

  const count = control<HTMLInputElement>('张数')
  expect([count.type, count.min, count.max]).toEqual(['number', '1', '10'])
  await change(count, '3')
  expect(values.params.n).toBe(3)
  // An emptied number is an unset parameter, not a zero.
  await change(count, '')
  expect(values.params.n).toBe('')

  expect(control<HTMLInputElement>('终端用户标识').maxLength).toBe(64)
})

it('sets a switch on or off as a real boolean, or leaves it unset', async () => {
  await mount({ llm_id: DESCRIBED, params: { watermark: false } })

  const watermark = control<HTMLSelectElement>('水印')
  expect(
    [...watermark.options].map((option) => [option.value, option.text]),
  ).toEqual([
    ['', ''],
    ['true', '开启'],
    ['false', '关闭'],
  ])
  expect(watermark.value).toBe('false')
  await change(watermark, 'true')
  expect(values.params.watermark).toBe(true)
  await change(watermark, 'false')
  expect(values.params.watermark).toBe(false)
  // Unset is neither: the model's own default then applies.
  await change(watermark, '')
  expect(values.params.watermark).toBe('')
})

it("groups an object parameter's members and keeps them under its name", async () => {
  await mount({
    llm_id: DESCRIBED,
    params: { layer_decomposition_options: { max_images: 8 } },
  })

  const group = container.querySelector('fieldset')!
  expect(group.querySelector('legend')!.textContent).toBe('图层拆分选项')
  expect(
    [...group.querySelectorAll('label')].map((label) => label.textContent),
  ).toEqual(['最多图片数', '识别文字'])

  const most = control<HTMLInputElement>('最多图片数')
  expect([most.type, most.min, most.max, most.value]).toEqual([
    'number',
    '2',
    '100',
    '8',
  ])
  await change(most, '5')
  await change(control<HTMLSelectElement>('识别文字'), 'true')
  expect(values.params.layer_decomposition_options).toEqual({
    max_images: 5,
    text_recognition: true,
  })
})

it('explains a parameter in its own words, else in the words of the driver', async () => {
  await mount({ llm_id: DESCRIBED, params: {} })

  const help = (text: string) =>
    [...container.querySelectorAll('label')]
      .find((label) => label.textContent === text)!
      .parentElement!.querySelector<HTMLElement>('.cursor-help')
  // Nothing to say about a parameter neither side describes.
  expect(help('bare_knob')).toBeNull()
  for (const [label, text] of [
    ['张数', '一次调用生成的图片数量。'],
    ['vendor_knob', 'What the vendor says this does.'],
  ]) {
    await act(async () => help(label)!.focus())
    await vi.waitFor(() =>
      expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(
        text,
      ),
    )
    await act(async () => help(label)!.blur())
    await vi.waitFor(() =>
      expect(document.querySelector('[role="tooltip"]')).toBeNull(),
    )
  }
  expect(container.querySelector('legend')!.title).toBe(
    '仅在开启图层拆分时生效。',
  )
})

it("explains a parameter with its provider's own values and limits where this app has them", async () => {
  await mount({ llm_id: SEEDREAM, params: {} })

  const said = async (text: string) => {
    const help = [...container.querySelectorAll('label')]
      .find((label) => label.textContent === text)!
      .parentElement!.querySelector<HTMLElement>('.cursor-help')!
    await act(async () => help.focus())
    await vi.waitFor(() =>
      expect(document.querySelector('[role="tooltip"]')).not.toBeNull(),
    )
    const tip = document.querySelector('[role="tooltip"]')!.textContent
    await act(async () => help.blur())
    await vi.waitFor(() =>
      expect(document.querySelector('[role="tooltip"]')).toBeNull(),
    )
    return tip
  }
  // Seedream's sizes are its own: neither the general text nor the driver's
  // English stands in for them.
  expect(await said('尺寸')).toBe(
    zhFlow.flow.imageGenerationParamTips.VolcEngine.size,
  )
  expect(await said('尺寸')).toContain('921600')
  // A member of a group is looked up the same way.
  expect(await said('模式')).toBe('改写模式；Seedream 5.5 只有 standard。')
  // What the provider has no words of its own for keeps the general text.
  expect(await said('水印')).toBe(
    zhFlow.flow.imageGenerationParamTips.watermark,
  )
})

it('says which empty parameters the chat model decides and which the image model does', async () => {
  await mount({ llm_id: DESCRIBED, params: {} })

  const tips = [...container.querySelectorAll('p')].map(
    (tip) => tip.textContent,
  )
  expect(tips).toEqual([
    '留空时由对话模型按每次请求决定。',
    '留空时由对话模型按每次请求决定。',
    ...Array<string>(8).fill('留空时使用模型的默认值。'),
  ])
})

it('leaves nothing to the chat model once a switch turns the tool into another kind of call', async () => {
  await mount({ llm_id: DESCRIBED, params: { layer_decomposition: false } })

  const tips = () =>
    [...container.querySelectorAll('p')].map((tip) => tip.textContent)
  expect(tips().slice(0, 2)).toEqual(
    Array<string>(2).fill('留空时由对话模型按每次请求决定。'),
  )
  await change(control<HTMLSelectElement>('图层拆分'), 'true')
  expect(new Set(tips())).toEqual(new Set(['留空时使用模型的默认值。']))
})

it.each([{}, { llm_id: BARE }, { llm_id: 'c'.repeat(32) }])(
  'offers no parameter without a model that lists them: %o',
  async (form) => {
    await mount(form)

    expect(labels()).toEqual(['生图模型'])
  },
)
