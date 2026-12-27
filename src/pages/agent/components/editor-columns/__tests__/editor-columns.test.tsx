import { act, useLayoutEffect } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { useViewPreferences } from '../../../canvas/view-preferences'
import type { FormOpening } from '../../../hooks/use-show-drawer'
import { EditorColumns } from '..'
import {
  useEditorColumns,
  type EditorColumnsState,
} from '../use-editor-columns'

const view = createReactHarness()
let total: number
let top: number
let resized: () => void
let columns: EditorColumnsState
const mounted = vi.fn()

function Canvas({ side }: { side: number }) {
  mounted(side)
  return <p>canvas</p>
}
function Editor(panels: { form?: FormOpening; run?: boolean; rail?: null }) {
  const { form, run = false, rail = <button>Publish</button> } = panels
  const state = useEditorColumns({ form, run, rail: !!rail })
  useLayoutEffect(() => void (columns = state))
  return (
    <EditorColumns columns={state} rail={rail}>
      <Canvas side={state.side} />
    </EditorColumns>
  )
}
const resize = (width: number) =>
  act(async () => {
    total = width
    resized()
  })
const rail = () => document.querySelector<HTMLElement>('.editor-columns-rail')!
const layout = () =>
  document.querySelector<HTMLElement>('.editor-columns')!.dataset.layout

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, top, total, 700 - top),
  )
  mounted.mockClear()
  total = 1100
  top = 126
  localStorage.clear()
  useViewPreferences.setState({ formWidth: undefined })
})
afterEach(async () => {
  await view.cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('mounts the canvas once its width is known, for the first fit', async () => {
  await view.render(<Editor />)
  expect(mounted.mock.calls[0]).toEqual([320])
})

it('puts the form over the rail and brings the rail back as it was', async () => {
  await view.render(<Editor />)
  const before = rail()
  expect(before.hasAttribute('inert')).toBe(false)
  expect(columns).toMatchObject({ docks: true, docked: false, side: 320 })

  await view.render(<Editor form={{ focus: false }} />)
  expect(columns).toMatchObject({ docked: true, formShown: true })
  expect(columns.side).toBe(columns.form)
  // Out of reach of Tab and of screen readers, but still there.
  expect(rail()).toBe(before)
  expect(before.hasAttribute('inert')).toBe(true)

  await view.render(<Editor />)
  expect(rail()).toBe(before)
  expect(before.hasAttribute('inert')).toBe(false)
  expect(columns.side).toBe(320)
})

it('takes the whole width without a rail', async () => {
  await view.render(<Editor rail={null} />)
  expect(document.querySelector('.editor-columns-rail')).toBeNull()
  expect(columns.side).toBe(0)
})

it('lets an open form wait behind the run panel when only one fits', async () => {
  total = 962
  const opening = { focus: false }
  await view.render(<Editor form={opening} />)
  expect(columns.docked).toBe(true)

  await view.render(<Editor form={opening} run />)
  expect(columns).toMatchObject({ formShown: false, docked: false })
  // It leaves from its column; becoming a sheet first would be a jump.
  expect(columns.docks).toBe(true)

  // One that is asked for now lies on top.
  await view.render(<Editor form={{ focus: true }} run />)
  expect(columns).toMatchObject({ formShown: true, docks: false })

  await view.render(<Editor form={opening} />)
  expect(columns).toMatchObject({ formShown: true, docked: true })

  // With the room for both, it does not have to wait.
  await view.render(<Editor form={opening} run />)
  expect(columns.formShown).toBe(false)
  await resize(1200)
  expect(columns).toMatchObject({ formShown: true, docked: true })
  expect(total - columns.side).toBeGreaterThanOrEqual(352)
})

it('stacks the rail under the canvas on a narrow page and keeps sheets there', async () => {
  total = 390
  const opening = { focus: false }
  await view.render(<Editor form={opening} />)
  expect(layout()).toBe('stacked')
  expect(columns).toMatchObject({ docks: false, formShown: true, run: 0 })
  expect(rail().hasAttribute('inert')).toBe(false)
  await view.render(<Editor form={opening} run />)
  expect(columns.formShown).toBe(true)

  await resize(1100)
  expect(layout()).toBe('columns')
})

it('tells the sheets over the page where the editor starts', async () => {
  const start = () =>
    document.documentElement.style.getPropertyValue('--editor-top')
  await view.render(<Editor />)
  expect(start()).toBe('126px')
  // The header wraps onto a second line.
  top = 177
  await resize(390)
  expect(start()).toBe('177px')
  await view.cleanup()
  expect(start()).toBe('')
})

it('says how large the canvas will be before a panel has moved', async () => {
  await view.render(<Editor />)
  const { width } = columns.canvasSize({ form: true })
  expect(columns.canvasSize().width).toBe(780)
  await view.render(<Editor form={{ focus: false }} />)
  expect(columns.canvasSize().width).toBe(width)
})

it('renders only when a column changes', async () => {
  await view.render(<Editor rail={null} />)
  mounted.mockClear()
  for (let width = 1100; width < 1110; width += 1) await resize(width)
  const renders = mounted.mock.calls.length
  mounted.mockClear()
  await act(async () => resized())
  expect(mounted).not.toHaveBeenCalled()
  expect(renders).toBeLessThan(20)
})

it('uses the remembered width as far as there is room for it', async () => {
  await view.render(<Editor form={{ focus: false }} />)
  await act(async () => useViewPreferences.setState({ formWidth: 700 }))
  expect(columns.form).toBe(700)
  await resize(900)
  expect(columns.form).toBe(548)
  // What was dragged is still known when the room is back.
  await resize(1100)
  expect(columns.form).toBe(700)
})
