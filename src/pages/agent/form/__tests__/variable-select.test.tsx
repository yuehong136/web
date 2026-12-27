import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { VariableSelect } from '../components/variable-select'
import useGraphStore from '../../store'
import { Operator } from '../../constant'
import { buildGraphNode } from '../../operators'
import type { RAGFlowNodeType } from '../../types'
import { setProductLanguage } from '@/locales/i18n'
import { loadLocaleResource } from '@/locales/locale-registry'

vi.mock('../../hooks/use-get-begin-query', () => ({
  useBuildPromptVariableOptions: () => [
    {
      label: 'Inputs',
      title: 'Inputs',
      options: [
        { label: 'Uploads', value: 'Begin:input@uploads', type: 'array<file>' },
        {
          label: 'Strings',
          value: 'Begin:input@strings',
          type: 'array<string>',
        },
        {
          label: 'structured',
          value: 'Agent:previous@structured',
          type: 'object',
        },
      ],
    },
  ],
}))

let root: Root
let container: HTMLDivElement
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
  Element.prototype.scrollIntoView = vi.fn()
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  useGraphStore.setState({ nodes: [] })
  container.remove()
  vi.unstubAllGlobals()
})
it('searches duplicate labels while selecting the explicit variable identity', async () => {
  const onChange = vi.fn()
  await act(async () =>
    root.render(
      <VariableSelect
        onChange={onChange}
        options={[
          {
            label: 'Variables',
            title: 'Variables',
            options: [
              { label: 'Same label', value: 'alpha.output' },
              { label: 'Same label', value: 'beta.output' },
              {
                label: 'Nested',
                value: 'object.output',
                children: [{ label: 'Leaf', value: 'object.leaf' }],
              },
            ],
          },
        ]}
      />,
    ),
  )
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[role="combobox"]')!.click(),
  )
  expect(
    [...document.querySelectorAll('[role="option"]')].map((item) =>
      item.getAttribute('data-value'),
    ),
  ).toEqual(['alpha.output', 'beta.output', 'object.leaf'])
  const input = document.querySelector<HTMLInputElement>(
    'input[role="combobox"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'Same label')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
  await act(async () =>
    document.querySelector<HTMLElement>('[data-value="beta.output"]')!.click(),
  )
  expect(onChange).toHaveBeenCalledExactlyOnceWith('beta.output')
})

it.each([
  ['en-US', 'Input image files'],
  ['zh-CN', '输入图片文件'],
  ['ko-KR', '입력 이미지 파일'],
] as const)(
  'describes the image source variable in %s',
  async (locale, label) => {
    expect(await loadLocaleResource(locale, ['flow'])).toHaveProperty(
      'flow.visualInputFile',
      label,
    )
  },
)

it('offers array<File> for input images and stores the exact reference', async () => {
  const { QueryVariable } = await import('../components/query-variable')
  const { Form } = await import('@/components/ui/form')
  const { useForm } = await import('react-hook-form')
  const property = { type: 'array', items: { type: 'file' } }
  const structured = {
    type: 'object',
    properties: {
      report: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            files: property,
            text: { type: 'string' },
          },
        },
      },
      attachments: property,
    },
  }
  useGraphStore.setState({
    nodes: [
      buildGraphNode(Operator.Agent, {
        id: 'Agent:previous',
        form: { outputs: { structured } },
      }) as RAGFlowNodeType,
    ],
  })
  let read!: () => string
  function VisualFileConsumer() {
    const form = useForm({ defaultValues: { visual_files_var: '' } })
    read = () => form.getValues('visual_files_var')
    return (
      <Form {...form}>
        <QueryVariable
          name="visual_files_var"
          label="Input image files"
          types={['file']}
        />
      </Form>
    )
  }
  await act(async () => root.render(<VisualFileConsumer />))
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[role=combobox]')!.click(),
  )
  const values = [...document.querySelectorAll('[role="option"]')].map((item) =>
    item.getAttribute('data-value'),
  )
  expect(values).toContain('Begin:input@uploads')
  expect(values).not.toContain('Agent:previous@structured')
  expect(values).not.toContain('Agent:previous@structured.report.text')
  expect(values).toContain('Agent:previous@structured.report.files')
  expect(values).toContain('Agent:previous@structured.attachments')
  expect(values).not.toContain('Begin:input@strings')
  await act(async () =>
    document
      .querySelector<HTMLElement>('[data-value="Begin:input@uploads"]')!
      .click(),
  )
  expect(read()).toBe('Begin:input@uploads')
  const trigger =
    container.querySelector<HTMLButtonElement>('[role="combobox"]')!
  expect(trigger.id).toBe(container.querySelector('label')!.htmlFor)
  await act(async () => trigger.click())
  const input = document.querySelector<HTMLInputElement>(
    'input[role="combobox"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, 'report files')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(1)
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
  expect(read()).toBe('Agent:previous@structured.report.files')
  expect(trigger.textContent).toContain('structured.report.files')
  const clear = container.querySelector<HTMLButtonElement>(
    'button[aria-label="Clear"]',
  )!
  expect(trigger.contains(clear)).toBe(false)
  await act(async () => clear.click())
  expect(read()).toBe('')
  expect(document.activeElement).toBe(trigger)
})

it('limits File compatibility to exact file arrays and preserves null-safe structured entries and array boundaries', async () => {
  const {
    isQueryVariableTypeMatch: match,
    filterQueryVariableOptionGroupsByTypes: filter,
  } = await import('../components/query-variable-utils')
  for (const type of ['file', 'array<file>', ' Array < FiLe > '])
    expect(match(type, ['file'])).toBe(true)
  for (const type of [
    'array',
    'array<string>',
    'array<filename>',
    'array<array<file>>',
    'object',
    undefined,
  ])
    expect(match(type, ['file'])).toBe(false)
  expect(match('file', ['array<file>'])).toBe(false)
  expect(match('array<file>', ['array<string>'])).toBe(false)
  expect(
    filter(
      [
        {
          label: 'Malformed',
          title: 'Malformed',
          options: [
            { label: 'Empty', value: undefined as never, type: 'object' },
          ],
        },
      ],
      ['file'],
    ),
  ).toEqual([])
  const { NoDebugOperatorsList, Operator } = await import('../../constant')
  expect(NoDebugOperatorsList).toContain(Operator.Loop)
})
