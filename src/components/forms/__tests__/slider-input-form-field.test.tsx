import { act, useEffect, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { useForm } from 'react-hook-form'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Form } from '@/components/ui/form'
import { ParserFieldScope } from '../parser-field-scope'
import { SliderInputFormField } from '../SliderInputFormField'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

let root: Root
let container: HTMLDivElement
/** Every value the form received, in order. */
let stored: unknown[]

function Harness({
  value,
  ...props
}: Omit<ComponentProps<typeof SliderInputFormField>, 'label'> & {
  value: unknown
}) {
  const form = useForm({ defaultValues: { [props.name]: value } })
  const { getValues, watch } = form
  useEffect(() => {
    const changes = watch(() => stored.push(getValues(props.name)))
    return () => changes.unsubscribe()
  }, [getValues, props.name, watch])
  return (
    <Form {...form}>
      <SliderInputFormField {...props} label="Chunk size" />
    </Form>
  )
}

const input = () =>
  container.querySelector<HTMLInputElement>('input[type="number"]')!
const label = () => container.querySelector('label')!

async function render(props: ComponentProps<typeof Harness>) {
  stored = []
  await act(async () => root.render(<Harness key={props.name} {...props} />))
}

async function type(text: string) {
  await act(async () => {
    input().focus()
    // React tracks the value through the native setter.
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input(), text)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function key(name: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    input().dispatchEvent(
      new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    )
  })
}

const leave = () => act(async () => input().blur())

/** Returns whether the browser's own reaction, focusing the field, runs. */
async function pointer(type: string, x: number) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
  })
  await act(async () => label().dispatchEvent(event))
  return !event.defaultPrevented
}

beforeEach(() => {
  stored = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
})

it('keeps a half-typed number out of the form until it is in range', async () => {
  await render({ name: 'size', value: 1024, min: 512, max: 8196 })

  await type('2')
  expect(input().value).toBe('2')
  expect(stored).toEqual([])
  await type('20')
  await type('204')
  expect(stored).toEqual([])
  await type('2048')
  expect(stored).toEqual([2048])
  await leave()
  expect(input().value).toBe('2048')
  expect(stored).toEqual([2048])
})

it('clamps on blur and on Enter, without submitting the form', async () => {
  await render({ name: 'size', value: 1024, min: 512, max: 8196 })

  await type('90000')
  expect(input().value).toBe('90000')
  expect(stored).toEqual([])
  await leave()
  expect(input().value).toBe('8196')
  expect(stored).toEqual([8196])

  await type('3')
  const enter = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  })
  await act(async () => input().dispatchEvent(enter))
  expect(enter.defaultPrevented).toBe(true)
  expect(input().value).toBe('512')
  expect(stored).toEqual([8196, 512])
})

it('restores the value from before the edit when the field is left empty', async () => {
  await render({ name: 'size', value: 128, min: 1, max: 2048 })

  // Backspacing passes through 12 and 1, which are valid on their own.
  await type('12')
  await type('1')
  await type('')
  expect(input().value).toBe('')
  await leave()
  expect(input().value).toBe('128')
  expect(stored.at(-1)).toBe(128)
})

it('does not touch the form when nothing was changed', async () => {
  await render({ name: 'size', value: '128', min: 1, max: 2048 })
  await act(async () => input().focus())
  await leave()
  expect(stored).toEqual([])
})

it('shows and stores percentages as fractions', async () => {
  await render({
    name: 'overlap',
    value: 0.1,
    min: 0,
    max: 0.3,
    step: 0.01,
    percentage: true,
  })
  expect(input().value).toBe('10')
  await type('25')
  expect(stored).toEqual([0.25])
  await type('45')
  expect(stored).toEqual([0.25])
  await leave()
  expect(input().value).toBe('30')
  expect(stored).toEqual([0.25, 0.3])
})

it('reads both overlap units of a document and stores the fraction', async () => {
  await act(async () =>
    root.render(
      <ParserFieldScope.Provider value="document">
        <Harness
          name="parser_config.overlapped_percent"
          value={20}
          max={0.3}
          step={0.01}
          percentage
        />
      </ParserFieldScope.Provider>,
    ),
  )
  expect(input().value).toBe('20')
  await type('85')
  expect(stored.at(-1)).toBe(0.85)
})

it('steps with the arrow keys, ten times with Shift and finely with Alt', async () => {
  await render({ name: 'threshold', value: 0.1, min: 0, max: 1, step: 0.01 })
  await key('ArrowUp')
  await key('ArrowUp', { shiftKey: true })
  await key('ArrowDown', { altKey: true })
  expect(stored).toEqual([0.11, 0.21, 0.209])
  await key('ArrowUp', { isComposing: true })
  expect(stored).toHaveLength(3)

  await render({ name: 'typed', value: 0.1, min: 0, max: 1, step: 0.01 })
  await type('5')
  await key('ArrowDown')
  expect(input().value).toBe('1')
})

it('scrubs the value by dragging the label, and still focuses on a press', async () => {
  // The press is captured, so that a release anywhere ends the drag.
  const capture = vi.fn()
  Element.prototype.setPointerCapture = capture
  await render({ name: 'size', value: 128, min: 1, max: 140 })
  await pointer('pointerdown', 100)
  expect(capture).toHaveBeenCalledOnce()
  await pointer('pointermove', 102)
  expect(stored).toEqual([])
  await pointer('pointermove', 110)
  expect(stored).toEqual([133])
  // Past the end the pointer turns around at once.
  await pointer('pointermove', 400)
  await pointer('pointermove', 398)
  expect(stored).toEqual([133, 140, 139])
  await pointer('pointerup', 398)
  expect(await pointer('click', 398)).toBe(false)

  await pointer('pointermove', 300)
  expect(stored).toHaveLength(3)
  await pointer('pointerdown', 100)
  await pointer('pointerup', 100)
  expect(await pointer('click', 100)).toBe(true)
})

it.each([
  ['auto_keywords', 30, 32],
  ['auto_questions', 10, 10],
] as const)(
  'preserves the document-specific %s range in the compact layout',
  async (field, datasetMax, documentMax) => {
    await act(async () =>
      root.render(
        <ParserFieldScope.Provider value="document">
          <Harness
            name={`parser_config.${field}`}
            value={0}
            max={datasetMax}
            layout="compact"
          />
        </ParserFieldScope.Provider>,
      ),
    )
    expect(input().max).toBe(String(documentMax))
    await type('999')
    await leave()
    expect(stored.at(-1)).toBe(documentMax)
    await type('0')
    await leave()
    expect(stored.at(-1)).toBe(0)
  },
)
