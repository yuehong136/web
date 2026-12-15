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
            seed: { type: 'integer' },
          },
          per_request: ['size', 'background'],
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
    options: { value: string }[]
    allowClear?: boolean
  }) => (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {allowClear ? <option value="" /> : null}
      {options.map((option) => (
        <option key={option.value}>{option.value}</option>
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
  expect(labels()).toEqual(['生图模型', '尺寸', '背景', '张数', 'seed'])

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
})

it('says which empty parameters the chat model decides and which the image model does', async () => {
  await mount({ llm_id: DESCRIBED, params: {} })

  const tips = [...container.querySelectorAll('p')].map(
    (tip) => tip.textContent,
  )
  expect(tips).toEqual([
    '留空时由对话模型按每次请求决定。',
    '留空时由对话模型按每次请求决定。',
    '留空时使用模型的默认值。',
    '留空时使用模型的默认值。',
  ])
})

it.each([{}, { llm_id: BARE }, { llm_id: 'c'.repeat(32) }])(
  'offers no parameter without a model that lists them: %o',
  async (form) => {
    await mount(form)

    expect(labels()).toEqual(['生图模型'])
  },
)
