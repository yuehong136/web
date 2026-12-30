import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CatalogModel } from '@/api/llm-provider-types'
import i18n from '@/locales/i18n'
import { InstanceModelEditor } from '../instance-model-editor'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
const candidates: CatalogModel[] = [
  {
    name: 'gpt-image-2.6-flare',
    model_types: ['image_generation'],
    alias: [],
    context_length: 0,
    is_tools: false,
  },
  {
    name: 'gpt-5.4',
    model_types: ['chat', 'image2text'],
    alias: [],
    context_length: 1050000,
    max_output: 64000,
    is_tools: true,
  },
]
const submitted = vi.fn()
let root: Root
let container: HTMLDivElement

beforeEach(() => {
  submitted.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function mount(offered?: CatalogModel[]) {
  await act(async () =>
    root.render(
      <InstanceModelEditor
        candidates={offered}
        submitLabel={i18n.t('common.save')}
        onSubmit={submitted}
      />,
    ),
  )
}
const nameInput = () =>
  container.querySelector<HTMLInputElement>('input[required]')!
async function type(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(nameInput(), value)
    nameInput().dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function save() {
  await act(async () =>
    container.querySelector<HTMLButtonElement>('button[type=submit]')!.click(),
  )
}

it('offers the catalog models by name and registers a chosen one as the catalog declares it', async () => {
  await mount(candidates)

  const offered = document.getElementById(nameInput().getAttribute('list')!)!
  expect(
    [...offered.querySelectorAll('option')].map((option) => option.value),
  ).toEqual(['gpt-image-2.6-flare', 'gpt-5.4'])

  await type('gpt-image-2.6-flare')
  await save()
  expect(submitted).toHaveBeenLastCalledWith({
    model_name: 'gpt-image-2.6-flare',
    model_types: ['image_generation'],
    max_tokens: 0,
    is_tools: false,
  })

  await type('gpt-5.4')
  await save()
  expect(submitted).toHaveBeenLastCalledWith({
    model_name: 'gpt-5.4',
    model_types: ['chat', 'image2text'],
    max_tokens: 1050000,
    is_tools: true,
  })
})

it('still takes a name the catalog does not list, as a chat model unless told otherwise', async () => {
  await mount(candidates)

  await type('my-own-model')
  await save()

  expect(submitted).toHaveBeenLastCalledWith({
    model_name: 'my-own-model',
    model_types: ['chat'],
    max_tokens: 0,
    is_tools: false,
  })
})

it('offers nothing where there is no catalog', async () => {
  await mount()

  expect(nameInput().hasAttribute('list')).toBe(false)
  expect(container.querySelector('datalist')).toBeNull()
})

it('switches a manual declaration between a video job and regular chat capabilities', async () => {
  await mount()
  await type('doubao-seedance-2-5-260628')
  const toggle = (type: string) =>
    act(async () =>
      container.querySelector<HTMLButtonElement>(`[id$="-${type}"]`)!.click(),
    )
  await toggle('image2text')
  await toggle('video_generation')
  await save()
  expect(submitted).toHaveBeenLastCalledWith({
    model_name: 'doubao-seedance-2-5-260628',
    model_types: ['video_generation'],
    max_tokens: 0,
    is_tools: false,
  })
  await type('some-chat-model')
  await toggle('chat')
  await toggle('image2text')
  await save()
  expect(submitted).toHaveBeenLastCalledWith(
    expect.objectContaining({
      model_types: ['chat', 'image2text'],
    }),
  )
})

it.each([
  [8192, false],
  [0, true],
] as const)(
  'keeps the registered %s token limit and %s tool setting when the catalog refreshes',
  async (tokens, tools) => {
    const existing = {
      name: 'gpt-5.4',
      model_types: ['chat' as const],
      max_tokens: tokens,
      is_tools: tools,
    }
    const renderModel = async (catalog: CatalogModel[]) =>
      act(async () =>
        root.render(
          <InstanceModelEditor
            model={existing}
            candidates={catalog}
            existingNames={new Set([existing.name])}
            submitLabel={i18n.t('common.save')}
            onSubmit={submitted}
          />,
        ),
      )
    await renderModel(candidates)
    await renderModel(
      [...candidates]
        .reverse()
        .map((item) => ({ ...item, context_length: 999999, is_tools: !tools })),
    )
    expect(nameInput().disabled).toBe(true)
    expect(nameInput().value).toBe(existing.name)
    expect(
      container.querySelector<HTMLInputElement>('input[type=number]')!.value,
    ).toBe(String(tokens))
    expect(
      container.querySelector('[id$="-tools"]')?.getAttribute('aria-checked'),
    ).toBe(String(tools))
    await save()
    expect(submitted).toHaveBeenCalledWith({
      model_name: existing.name,
      model_types: ['chat'],
      max_tokens: tokens,
      is_tools: tools,
    })
  },
)
