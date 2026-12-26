import { $createTextNode, $getRoot, type LexicalEditor } from 'lexical'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { create } from 'zustand'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { PromptEditor } from '..'

vi.mock('@/pages/agent/hooks/use-get-begin-query', () => ({
  useBuildPromptVariableOptions: () => [],
}))
vi.mock('@/components/patterns/prompt-assist', () => ({
  PromptAssist: ({
    value,
    onApply,
  }: {
    value: string
    onApply: (next: string) => void
  }) => (
    <button
      type="button"
      data-apply
      onClick={() => onApply(`${value}\n\nCite {begin@query}.`)}
    >
      Apply
    </button>
  ),
}))

const question = {
  title: 'Begin',
  label: 'Begin',
  options: [{ label: 'query', value: 'begin@query', parentLabel: 'Begin' }],
}
/** Stands in for the node form that owns the value. */
const useForm = create(() => ({
  value: 'Answer {begin@query}',
  nodeId: 'Agent:a',
  options: [question],
}))
const show = useForm.setState

function Form() {
  return (
    <PromptEditor
      {...useForm()}
      onChange={(value = '') => {
        saved = value
        show({ value })
      }}
    />
  )
}

const view = createReactHarness()
let saved = ''

const root = () => document.querySelector<HTMLElement>('[contenteditable]')!
const editor = () =>
  (root() as HTMLElement & { __lexicalEditor: LexicalEditor }).__lexicalEditor
const text = () =>
  editor()
    .getEditorState()
    .read(() => $getRoot().getTextContent())
const tags = () => root().querySelectorAll('[data-lexical-decorator]').length
const type = (added: string) =>
  act(async () =>
    editor().update(() => {
      $getRoot()
        .selectEnd()
        .insertNodes([$createTextNode(added)])
    }),
  )
const press = (init: KeyboardEventInit) =>
  act(async () => {
    root().dispatchEvent(
      new KeyboardEvent('keydown', {
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    )
  })
const undo = () => press({ key: 'z', code: 'KeyZ' })
const redo = () => press({ key: 'y', code: 'KeyY' })

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // jsdom has no layout for the caret.
  Range.prototype.getBoundingClientRect ??= () => new DOMRect()
  vi.stubGlobal('scrollBy', vi.fn())
  saved = ''
  show(useForm.getInitialState())
  await view.render(<Form />)
}, 60_000)
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

it('undoes typing back to the loaded prompt and no further', async () => {
  expect(tags()).toBe(1)
  await undo()
  expect(text()).toBe('Answer {begin@query}')

  await type(' briefly')
  expect(saved).toBe('Answer {begin@query} briefly')
  await undo()
  expect(text()).toBe('Answer {begin@query}')
  expect(saved).toBe('Answer {begin@query}')
  expect(tags()).toBe(1)
  await undo()
  expect(text()).toBe('Answer {begin@query}')
  await redo()
  expect(saved).toBe('Answer {begin@query} briefly')
})

it('starts over when the value is set from outside', async () => {
  await type(' briefly')
  await act(async () => show({ value: 'Restored by the canvas' }))
  await undo()
  expect(text()).toBe('Restored by the canvas')
  await type('!')
  await undo()
  expect(text()).toBe('Restored by the canvas')
})

it('does not count turning a reference into a tag as a step', async () => {
  await act(async () => show({ options: [] }))
  expect(tags()).toBe(0)
  await type(' briefly')
  await act(async () => show({ options: [question] }))
  expect(tags()).toBe(1)
  await undo()
  expect(text()).toBe('Answer {begin@query}')
  await undo()
  expect(text()).toBe('Answer {begin@query}')
})

it('applies an AI suggestion as exactly one step, with its variables', async () => {
  await type(' briefly')
  await act(async () =>
    document.querySelector<HTMLElement>('[data-apply]')!.click(),
  )
  const applied = 'Answer {begin@query} briefly\n\nCite {begin@query}.'
  expect(saved).toBe(applied)
  expect(tags()).toBe(2)
  // Ready to go on writing, or to undo.
  await vi.waitFor(() => expect(document.activeElement).toBe(root()))
  await undo()
  expect(saved).toBe('Answer {begin@query} briefly')
  await redo()
  expect(saved).toBe(applied)
  expect(tags()).toBe(2)
  await undo()
  await undo()
  expect(saved).toBe('Answer {begin@query}')
})

it('never undoes into the prompt of the node shown before', async () => {
  await type(' briefly')
  await act(async () => show({ nodeId: 'Agent:b', value: 'Another prompt' }))
  expect(text()).toBe('Another prompt')
  await undo()
  expect(text()).toBe('Another prompt')
  await type('!')
  await undo()
  expect(saved).toBe('Another prompt')
})
