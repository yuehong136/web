import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppToaster } from '@/components/ui/app-toaster'
import {
  chooseOption,
  installFloatingDom,
} from '@/components/ui/__tests__/helpers/floating-dom'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { toast } from '@/lib/toast'
import { setProductLanguage } from '@/locales/i18n'
import { Operator, initialCodeValues } from '../../../constant'
import { FormRenderer } from '../../../features/form-sheet/components/form-renderer'
import {
  startHistory,
  undo,
  useHistoryState,
} from '../../../history/graph-history'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { CodeTemplatePresetMap } from '../../../utils/code-templates'
import { clearScriptDrafts } from '../script-drafts'

vi.mock('../code-script-editor', () => ({
  CodeScriptEditor: ({
    value,
    onChange,
  }: {
    value: string
    onChange: (value: string) => void
  }) => (
    <textarea
      aria-label="script"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}))
// The registry imports every node form; this is the one under test.
vi.mock(
  '../../../features/form-sheet/components/form-renderer-registry',
  async () => {
    const { CodeForm } = await import('../../code-form')
    return {
      migratedFormRenderers: { CodeExec: CodeForm, WaitingDialogue: CodeForm },
      legacyFormRenderers: {},
    }
  },
)

const { string_result: text, object_result: object } = CodeTemplatePresetMap
const PYTHON = 'def main(arg1, arg2):\n    return arg1.upper()'
const JAVASCRIPT = 'function main() { return 42 }\nmodule.exports = { main }'

/** As the canvas shows the form of the clicked node. */
function OpenForm({ open = true, id = 'Code:c' }) {
  const node = useGraphStore((state) =>
    state.nodes.find((item) => item.id === id),
  )
  return (
    <>
      <AppToaster />
      {open && <FormRenderer node={node} rendererKey={node?.data.label} />}
    </>
  )
}

const view = createReactHarness()
let restoreDom: () => void
let stop: () => void

const stored = (id = 'Code:c') =>
  useGraphStore.getState().getNode(id)?.data.form as {
    lang: string
    script: string
    outputs: Record<string, { type: string }>
    arguments: Record<string, unknown>
  }
const fill = (field: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(field),
      'value',
    )!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
const type = (value: string) => fill(document.querySelector('textarea')!, value)
const select = (index: number) =>
  document.querySelectorAll<HTMLElement>('[role="combobox"]')[index]
const switchTo = (language: string) => chooseOption(select(0), language)
const apply = (template: string) => chooseOption(select(1), template)
const settle = () =>
  act(
    async () => void (await new Promise((resolve) => setTimeout(resolve, 20))),
  )
const notice = () =>
  document.querySelector<HTMLElement>(
    '[data-sonner-toast]:not([data-removed="true"])',
  )
const undoFromNotice = async () => {
  await act(async () =>
    notice()!.querySelector<HTMLButtonElement>('[data-button]')!.click(),
  )
  await settle()
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  restoreDom = installFloatingDom()
  await setProductLanguage('en-US')
  useGraphStore.setState({
    ...useGraphStore.getInitialState(),
    nodes: [
      {
        id: 'Code:c',
        type: 'ragNode',
        position: { x: 0, y: 0 },
        data: { label: Operator.Code, name: 'c', form: initialCodeValues },
      },
      {
        id: 'WaitingDialogue:w',
        type: 'ragNode',
        position: { x: 0, y: 0 },
        data: { label: Operator.WaitingDialogue, name: 'w', form: {} },
      },
    ] as unknown as RAGFlowNodeType[],
  })
  stop = startHistory()
  await view.render(<OpenForm />)
  await act(async () => {
    await vi.dynamicImportSettled()
  })
})
afterEach(async () => {
  toast.dismiss()
  await view.cleanup()
  stop()
  clearScriptDrafts()
  useGraphStore.setState(useGraphStore.getInitialState())
  restoreDom()
  vi.unstubAllGlobals()
})

it('keeps the code of each language, also after the panel was closed', async () => {
  await type(PYTHON)
  await switchTo('JavaScript')
  expect(stored()).toMatchObject({
    lang: 'javascript',
    script: text.scripts.javascript,
  })
  await type(JAVASCRIPT)

  await view.render(<OpenForm open={false} />)
  await view.render(<OpenForm />)
  await settle()
  await switchTo('Python')
  expect(stored()).toMatchObject({ lang: 'python', script: PYTHON })
  await switchTo('JavaScript')
  expect(stored()).toMatchObject({ lang: 'javascript', script: JAVASCRIPT })
  // What waits for its turn is not part of the canvas.
  expect(JSON.stringify(useGraphStore.getState().nodes)).not.toContain('upper')
})

it('gives the code back with the type it returned', async () => {
  await type(PYTHON)
  await switchTo('JavaScript')
  await apply('Return object')
  expect(stored().outputs.result.type).toBe('object')
  await switchTo('Python')
  expect(stored()).toMatchObject({
    script: PYTHON,
    outputs: { result: { type: 'string' } },
  })
})

it('replaces an untouched template without a word', async () => {
  await apply('Return object')
  await switchTo('JavaScript')
  await settle()
  expect(stored()).toMatchObject({
    lang: 'javascript',
    script: object.scripts.javascript,
    outputs: { result: { type: 'object' } },
  })
  expect(notice()).toBeNull()
})

it('applies the current template again, and takes it back in one piece', async () => {
  await type(PYTHON)
  const steps = () => useHistoryState.getState().canUndo
  await apply('Return object')
  await settle()
  expect(stored()).toMatchObject({
    script: object.scripts.python,
    outputs: { result: { type: 'object' } },
  })
  expect(notice()?.textContent).toMatch(/Return object.*Undo/)

  await undoFromNotice()
  expect(stored()).toMatchObject({
    lang: 'python',
    script: PYTHON,
    outputs: { result: { type: 'string' } },
  })
  expect(document.querySelector('textarea')!.value).toBe(PYTHON)
  // It was the undo step itself: the next one takes back the typing.
  expect(steps()).toBe(true)
  await act(async () => void undo())
  expect(stored().script).toBe(text.scripts.python)
  expect(steps()).toBe(false)
})

it('takes a switch to another language back after more edits, as a step', async () => {
  await type(PYTHON)
  await apply('Generate artifact')
  await switchTo('JavaScript')
  await type(JAVASCRIPT)
  await switchTo('Python')
  await settle()
  await act(async () => {
    window.dispatchEvent(new Event('pointerdown'))
    useGraphStore.getState().updateNodeName('Code:c', 'renamed')
  })

  await undoFromNotice()
  expect(stored()).toMatchObject({ lang: 'javascript', script: JAVASCRIPT })
  expect(useGraphStore.getState().getNode('Code:c')?.data.name).toBe('renamed')
  await act(async () => void undo())
  expect(stored().lang).toBe('python')
})

it('withdraws the notice once the canvas undid the switch', async () => {
  await type(PYTHON)
  await switchTo('JavaScript')
  await settle()
  await act(async () => void undo())
  expect(stored()).toMatchObject({ lang: 'python', script: PYTHON })
  await type(`${PYTHON} # more`)
  const before = useGraphStore.getState().nodes
  await vi.waitFor(() => expect(notice()).toBeNull())
  expect(useGraphStore.getState().nodes).toBe(before)
})

it('withdraws the notice when the canvas closes', async () => {
  await type(PYTHON)
  await switchTo('JavaScript')
  await settle()
  expect(notice()).not.toBeNull()
  await act(async () => useGraphStore.setState(useGraphStore.getInitialState()))
  await vi.waitFor(() => expect(notice()).toBeNull())
})

it('works the same for the retired waiting node that shares the form', async () => {
  await view.render(<OpenForm id="WaitingDialogue:w" />)
  await settle()
  await type(PYTHON)
  await switchTo('JavaScript')
  await switchTo('Python')
  expect(stored('WaitingDialogue:w')).toMatchObject({
    lang: 'python',
    script: PYTHON,
  })
})

it('saves the output under the name it was given, and under no other', async () => {
  const name = () =>
    document.querySelector<HTMLInputElement>('[aria-label="Output name"]')!
  for (const value of ['resul', 'answer']) await fill(name(), value)
  await settle()
  expect(name().value).toBe('answer')
  expect(Object.keys(stored().outputs)).toEqual(['answer'])

  // Nor do the defaults come back when the form opens again.
  await view.render(<OpenForm open={false} />)
  await act(async () =>
    useGraphStore
      .getState()
      .updateNodeForm('Code:c', { arguments: { query: 'sys.query' } }),
  )
  await view.render(<OpenForm />)
  await settle()
  await type(PYTHON)
  expect(name().value).toBe('answer')
  expect(stored()).toMatchObject({ script: PYTHON })
  expect(Object.keys(stored().outputs)).toEqual(['answer'])
  expect(Object.keys(stored().arguments)).toEqual(['query'])
})
