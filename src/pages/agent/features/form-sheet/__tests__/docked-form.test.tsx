import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  byRole,
  createReactHarness,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import i18n from '@/locales/i18n'
import { useViewPreferences } from '../../../canvas/view-preferences'
import { Operator } from '../../../constant'
import type { FormOpening } from '../../../hooks/use-show-drawer'
import useGraphStore from '../../../store'
import type { RAGFlowNodeType } from '../../../types'
import { FormSheet } from '..'

// The registry imports every node form; one field is enough here.
vi.mock('../components/form-renderer-registry', () => ({
  migratedFormRenderers: {
    Message: () => <textarea aria-label="Text" />,
  },
  legacyFormRenderers: {},
}))

const view = createReactHarness()
const onClose = vi.fn()
const byPointer: FormOpening = { focus: false }
const byKeyboard: FormOpening = { focus: true }

/** As the canvas arranges it: the column is elsewhere on the page. */
function Editor({
  open = true,
  docked = true,
  opening,
  id = 'Message:m',
}: {
  open?: boolean
  docked?: boolean
  opening?: FormOpening
  id?: string
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const width = useViewPreferences((state) => state.formWidth) ?? 400
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        {['Message:m', 'Message:n'].map((node) => (
          <div
            key={node}
            className="react-flow__node"
            data-id={node}
            tabIndex={0}
          />
        ))}
        <div className="editor-columns-side">
          <div ref={setSlot} data-slot-of-form />
        </div>
        <FormSheet
          open={open}
          node={useGraphStore.getState().getNode(id)}
          onClose={onClose}
          dock={docked ? { element: slot, width, max: 640 } : undefined}
          opening={opening}
        />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

const find = (selector: string) =>
  document.querySelector<HTMLElement>(selector)!
const form = () => find('[data-node-form]')
const node = (id = 'Message:m') => find(`[data-id="${id}"]`)
const focus = (element: HTMLElement) => act(async () => element.focus())
const pressOutside = (element: HTMLElement) =>
  act(async () => {
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click'])
      element.dispatchEvent(new MouseEvent(type, { bubbles: true }))
  })

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  onClose.mockClear()
  localStorage.clear()
  useViewPreferences.setState({ formWidth: undefined })
  useGraphStore.setState({
    ...useGraphStore.getInitialState(),
    nodes: ['Message:m', 'Message:n'].map((id) => ({
      id,
      type: 'messageNode',
      position: { x: 0, y: 0 },
      data: { label: Operator.Message, name: id, form: {} },
    })) as unknown as RAGFlowNodeType[],
  })
})
afterEach(async () => {
  await view.cleanup()
  useGraphStore.setState(useGraphStore.getInitialState())
  vi.unstubAllGlobals()
})

it('is drawn in the column and stays open while one works on the canvas', async () => {
  await view.render(<Editor opening={byPointer} />)
  expect(find('[data-slot-of-form]').contains(form())).toBe(true)
  await pressOutside(node('Message:n'))
  expect(onClose).not.toHaveBeenCalled()

  // As a sheet it is on top of the canvas, and a press beside it closes it.
  await view.render(<Editor docked={false} opening={byPointer} />)
  expect(find('[data-slot-of-form]').contains(form())).toBe(false)
  await pressOutside(node('Message:n'))
  expect(onClose).toHaveBeenCalled()
})

it('leaves the focus on a clicked node, but takes it when opened with the keyboard', async () => {
  await view.render(<Editor open={false} />)
  await focus(node())
  await view.render(<Editor opening={byPointer} />)
  expect(document.activeElement).toBe(node())

  await view.render(<Editor opening={byKeyboard} />)
  expect(document.activeElement).toBe(form())
})

it('closes on Escape and gives the focus to the node it shows by then', async () => {
  await view.render(<Editor open={false} />)
  await focus(node())
  await view.render(<Editor opening={byPointer} />)
  // On to the next node without closing it.
  await view.render(<Editor opening={byPointer} id="Message:n" />)
  await focus(find('textarea'))
  await press('Escape')
  expect(onClose).toHaveBeenCalledOnce()
  await view.render(<Editor open={false} id="Message:n" />)
  await vi.waitFor(() => expect(document.activeElement).toBe(node('Message:n')))
})

it('gives up only the new name on Escape and keeps the focus in place', async () => {
  await view.render(<Editor opening={byPointer} />)
  const rename = () =>
    find(`[aria-label="${i18n.t('agent.canvas.panel.rename')}"]`)
  const title = () => find('[data-node-form] input') as HTMLInputElement
  const type = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(title(), value)
      title().dispatchEvent(new Event('input', { bubbles: true }))
    })
  const name = () => useGraphStore.getState().getNode('Message:m')?.data.name

  await act(async () => rename().click())
  await type('Greeting')
  await press('Escape')
  expect(onClose).not.toHaveBeenCalled()
  expect(name()).toBe('Message:m')
  expect(document.activeElement).toBe(rename())

  await act(async () => rename().click())
  await type('Greeting')
  // The Enter that ends an IME composition is not the end of the name.
  await act(async () => {
    title().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        isComposing: true,
      }),
    )
  })
  expect(name()).toBe('Message:m')
  await press('Enter')
  expect(name()).toBe('Greeting')
  await press('Escape')
  expect(onClose).toHaveBeenCalledOnce()
})

it('does not take the focus from the canvas when it closes', async () => {
  await view.render(<Editor opening={byPointer} />)
  await focus(node('Message:n'))
  await view.render(<Editor open={false} />)
  await act(() => new Promise((done) => setTimeout(done, 20)))
  expect(document.activeElement).toBe(node('Message:n'))
})

it('changes its width with the keyboard and remembers it', async () => {
  await view.render(<Editor opening={byPointer} />)
  const [handle] = byRole('separator')
  const width = () => Number(handle.getAttribute('aria-valuenow'))
  expect(handle.getAttribute('aria-label')).toBeTruthy()
  expect(handle.getAttribute('aria-orientation')).toBe('vertical')
  await press('ArrowLeft', handle)
  expect(width()).toBe(416)
  await press('ArrowRight', handle)
  await press('ArrowRight', handle)
  expect(width()).toBe(384)
  await press('End', handle)
  await press('ArrowLeft', handle)
  expect(width()).toBe(640)
  await press('Home', handle)
  await press('ArrowRight', handle)
  expect(width()).toBe(320)
  expect(localStorage.getItem('agent-editor-view')).toContain('"formWidth":320')
  // The key the evidence panel of the chat uses is its own.
  expect(Object.keys(localStorage)).toEqual(['agent-editor-view'])

  await act(async () => {
    handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  })
  expect(width()).toBe(400)
  expect(localStorage.getItem('agent-editor-view')).not.toContain('formWidth')
})

it('follows the pointer without rendering and keeps the width on release', async () => {
  await view.render(<Editor opening={byPointer} />)
  const [handle] = byRole('separator')
  handle.setPointerCapture = vi.fn()
  const column = find('.editor-columns-side')
  const shown = () => column.style.getPropertyValue('--form')
  const pointer = (type: string, clientX: number) =>
    act(async () => {
      handle.dispatchEvent(
        new MouseEvent(type, { bubbles: true, button: 0, clientX }),
      )
    })

  await pointer('pointermove', 100)
  expect(shown()).toBe('')
  await pointer('pointerdown', 1000)
  await pointer('pointermove', 880)
  expect(shown()).toBe('520px')
  expect(column.hasAttribute('data-resizing')).toBe(true)
  expect(useViewPreferences.getState().formWidth).toBeUndefined()
  // Beyond the limits it stops, and does not lose the pointer.
  await pointer('pointermove', 0)
  expect(shown()).toBe('640px')
  await pointer('pointermove', 950)
  await pointer('pointerup', 950)
  expect(column.hasAttribute('data-resizing')).toBe(false)
  expect(useViewPreferences.getState().formWidth).toBe(450)

  await pointer('pointerdown', 950)
  await pointer('pointermove', 900)
  await pointer('pointercancel', 900)
  expect(shown()).toBe('450px')
  expect(useViewPreferences.getState().formWidth).toBe(450)

  // The form goes while its edge is held: the column is as before.
  await pointer('pointerdown', 950)
  await pointer('pointermove', 900)
  expect(shown()).toBe('500px')
  await view.render(<Editor docked={false} opening={byPointer} />)
  expect(shown()).toBe('450px')
  expect(column.hasAttribute('data-resizing')).toBe(false)
})
