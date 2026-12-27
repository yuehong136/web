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
