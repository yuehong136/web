import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import common from '@/locales/en-US/common'
import flow from '@/locales/en-US/flow'
import knowledge from '@/locales/en-US/knowledge'
import useGraphStore from '@/pages/agent/store'
import PipelineOperatorDialog from '../settings/PipelineOperatorDialog'
import type { PipelineNode } from '../settings/pipeline-parameters'

vi.mock('@/hooks/use-llm-request', () => ({
  useLLMGroupedOptionsByTypes: () => ({
    options: [],
    knownOptions: [],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

const i18n = createInstance()
const originalUpdate = useGraphStore.getState().updateNodeForm
const update = vi.fn()
const close = vi.fn()
const apply = vi.fn()
let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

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
  await i18n.init({
    lng: 'en-US',
    resources: {
      'en-US': { translation: { ...common, ...flow, ...knowledge } },
    },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  useGraphStore.setState({ updateNodeForm: update })
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  useGraphStore.setState({ updateNodeForm: originalUpdate })
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function mount(node: PipelineNode) {
  await act(async () =>
    root.render(
      <I18nextProvider i18n={i18n}>
        <PipelineOperatorDialog
          node={node}
          label="Index"
          close={close}
          apply={apply}
        />
      </I18nextProvider>,
    ),
  )
}

async function click(text: string) {
  const button = Array.from(
    document.querySelectorAll<HTMLButtonElement>('dialog button'),
  ).find((el) => el.textContent === text)
  expect(button).toBeDefined()
  await act(async () => button!.click())
}

it('loads an exact single search method without restoring the other default', async () => {
  await mount({
    id: 'index',
    name: 'tokenizer',
    params: {
      search_method: ['embedding'],
      filename_embd_weight: 0,
      fields: 'text',
    },
  })
  await click('Confirm')
  const expected = expect.objectContaining({
    search_method: ['embedding'],
    filename_embd_weight: 0,
  })
  expect(apply).toHaveBeenCalledWith(expected, expected)
  expect(close).toHaveBeenCalledOnce()
  expect(update).not.toHaveBeenCalled()
})

it('rejects an empty method selection and keeps the draft open', async () => {
  await mount({
    id: 'index',
    name: 'tokenizer',
    params: { search_method: [], fields: 'text' },
  })
  await click('Confirm')
  expect(apply).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  expect(document.querySelector('dialog [role="alert"]')).toBeTruthy()
  await click('Cancel')
  expect(close).toHaveBeenCalledOnce()
  expect(update).not.toHaveBeenCalled()
})

it.each(['tokenchunker', 'titlechunker'] as const)(
  'round-trips %s without inserting saved defaults or updating the canvas',
  async (name) => {
    await mount({
      id: 'split',
      name,
      params: {
        delimiter_mode: 'token_size',
        chunk_token_size: 384,
        children_delimiters: [],
      },
    })
    await click('Confirm')
    expect(apply).toHaveBeenCalledOnce()
    const [initial, next] = apply.mock.calls[0]
    expect(next).toEqual(initial)
    expect(close).toHaveBeenCalledOnce()
    expect(update).not.toHaveBeenCalled()
  },
)

it('keeps unsupported builtin edits open until the changed value is restored', async () => {
  await mount({
    id: 'index',
    name: 'tokenizer',
    params: {
      search_method: ['embedding'],
      filename_embd_weight: 0.15,
      fields: 'text',
    },
    writable: new Set(['fields', 'search_method']),
  })
  const number = document.querySelector<HTMLInputElement>(
    'dialog input[type=number]',
  )!
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!
  async function change(value: string) {
    await act(async () => {
      set.call(number, value)
      number.dispatchEvent(new Event('input', { bubbles: true }))
      number.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }
  await change('0.2')
  await click('Confirm')
  expect(apply).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  expect(
    document.querySelector('dialog [role="alert"]')?.textContent,
  ).toContain('filename_embd_weight')
  await change('0.15')
  await click('Confirm')
  expect(close).toHaveBeenCalledOnce()
  expect(apply).toHaveBeenCalledOnce()
})

it('keeps invalid PDF ranges open and applies only complete pairs with original page numbers', async () => {
  await mount({
    id: 'read',
    name: 'parser',
    params: {
      pdf: {
        parse_method: 'plain_text',
        output_format: 'json',
        suffix: ['pdf'],
        pages: [[1, 2]],
      },
    },
  })
  const inputs = () =>
    Array.from(
      document.querySelectorAll<HTMLInputElement>(
        'dialog input[data-pdf-page]',
      ),
    )
  const values = () => inputs().map((i) => i.value)
  expect(values()).toEqual(['1', '2'])
  await click('Add page range')
  expect(values()).toEqual(['1', '2', '1', '100000'])
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!
  const change = async (i: number, v: string) =>
    act(async () => {
      const number = inputs()[i]!
      set.call(number, v)
      number.dispatchEvent(new Event('input', { bubbles: true }))
      number.dispatchEvent(new Event('change', { bubbles: true }))
    })
  await change(2, '4')
  await change(3, '3')
  await click('Confirm')
  expect(apply).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  const message = () => document.querySelector('dialog')!.textContent
  expect(message()).toContain('Save failed')
  await change(3, '2')
  expect(message()).not.toContain('Save failed')
  expect(message()).toContain('Enter positive whole numbers')
  await change(3, '4')
  expect(message()).not.toContain('Enter positive whole numbers')
  await click('Confirm')
  expect(apply).toHaveBeenCalledOnce()
  expect(apply.mock.calls[0][1].pdf.pages).toEqual([
    [1, 2],
    [4, 4],
  ])
  expect(update).not.toHaveBeenCalled()
})

it('clears all PDF ranges explicitly and keeps non-PDF setups free of page settings', async () => {
  await mount({
    id: 'read',
    name: 'parser',
    params: {
      pdf: {
        parse_method: 'DeepDOC',
        output_format: 'json',
        suffix: ['pdf'],
        pages: [[3, 4]],
      },
    },
  })
  const remove = document.querySelector<HTMLButtonElement>(
    'dialog button[aria-label="Remove page range 1"]',
  )
  expect(remove).toBeTruthy()
  await act(async () => remove!.click())
  await click('Confirm')
  expect(apply).toHaveBeenCalledOnce()
  expect(apply.mock.calls[0][1].pdf.pages).toEqual([])
})

it('restores saved PDF pairs in user order and discards a cancelled range edit', async () => {
  const pages = [
    [8, 9],
    [1, 3],
    [5, 5],
  ]
  const node: PipelineNode = {
    id: 'parser',
    name: 'parser',
    params: {
      pdf: {
        parse_method: 'plain_text',
        output_format: 'json',
        suffix: ['pdf'],
        pages,
      },
    },
  }
  const values = () =>
    Array.from(
      document.querySelectorAll<HTMLInputElement>(
        'dialog input[data-pdf-page]',
      ),
      (input) => input.value,
    )
  await mount(node)
  const expected = ['8', '9', '1', '3', '5', '5']
  expect(values()).toEqual(expected)
  await click('Add page range')
  expect(values()).toEqual([...expected, '1', '100000'])
  await click('Cancel')
  expect(close).toHaveBeenCalledOnce()
  expect(apply).not.toHaveBeenCalled()
  await act(async () => root.render(null))
  await mount(node)
  expect(values()).toEqual(expected)
  expect(pages).toEqual([
    [8, 9],
    [1, 3],
    [5, 5],
  ])
  expect(update).not.toHaveBeenCalled()
})

it('adds and removes child delimiters without submitting the operator until explicit confirmation', async () => {
  await mount({
    id: 'split',
    name: 'tokenchunker',
    params: {
      delimiter_mode: 'delimiter',
      delimiters: ['---'],
      children_delimiters: ['##'],
    },
  })
  const children = Array.from(document.querySelectorAll('dialog section')).find(
    (section) =>
      section.querySelector('label')?.textContent === 'Children Delimiters',
  )!
  const inputs = () => Array.from(children.querySelectorAll('input'))
  const add = children.querySelector('button')!
  const form = add.closest('form')!
  const submitted = vi.fn()
  form.addEventListener('submit', submitted)
  expect(inputs().map((field) => field.value)).toEqual(['##'])
  expect(add.type).toBe('button')
  await act(async () => add.click())
  expect(inputs()).toHaveLength(2)
  const remove = Array.from(children.querySelectorAll('button')).at(-1)!
  expect(remove.type).toBe('button')
  await act(async () => remove.click())
  expect(inputs().map((field) => field.value)).toEqual(['##'])
  await act(async () => add.click())
  const input = inputs().at(-1)!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, '###')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(submitted).not.toHaveBeenCalled()
  expect(apply).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
  await click('Confirm')
  expect(apply).toHaveBeenCalledOnce()
  expect(apply.mock.calls[0][1].children_delimiters).toEqual(['##', '###'])
  expect(close).toHaveBeenCalledOnce()
  expect(update).not.toHaveBeenCalled()
})

it('round trips literal separators in token mode without leaking their visual escapes', async () => {
  const node: PipelineNode = {
    id: 'split',
    name: 'tokenchunker',
    params: { delimiters: ['\r\n', ' ', '`END`', '\\n'] },
  }
  const inputs = () =>
    Array.from(
      document.querySelectorAll<HTMLInputElement>(
        'dialog input[aria-label^="Preferred breaks"]',
      ),
    )
  await mount(node)
  expect(inputs().map((input) => input.value)).toEqual([
    '\\r\\n',
    '\\s',
    '`END`',
    '\\\\n',
  ])
  const remove = document.querySelector<HTMLButtonElement>(
    'button[aria-label="Remove Preferred breaks 3"]',
  )!
  await act(async () => remove.click())
  await click('Cancel')
  expect(apply).not.toHaveBeenCalled()
  await act(async () => root.render(null))
  await mount(node)
  expect(inputs()).toHaveLength(4)
  await click('Confirm')
  expect(apply.mock.calls[0][1].delimiters).toEqual(node.params.delimiters)
  expect(update).not.toHaveBeenCalled()
})

it('preserves an explicit empty list across a mode switch', async () => {
  await mount({
    id: 'split',
    name: 'tokenchunker',
    params: { delimiter_mode: 'token_size', delimiters: [] },
  })
  expect(document.body.textContent).toContain('Using built-in breaks')
  await click('Delimiters')
  expect(document.body.textContent).not.toContain('Using built-in breaks')
  await click('Token Size')
  expect(document.body.textContent).toContain('Using built-in breaks')
  await click('Confirm')
  expect(apply.mock.calls[0][1].delimiters).toEqual([])
  expect(update).not.toHaveBeenCalled()
})
