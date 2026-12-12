import { act, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Dialog, DialogContent } from '../dialog'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectLabel,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../select'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '../sheet'
import { findOption, installFloatingDom } from './helpers/floating-dom'
import { stubNativeDialog } from './native-dialog'
import { ScopedTheme } from '@/themes/scoped-theme'

let root: Root | undefined
let restoreDom: (() => void) | undefined

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restoreDom = installFloatingDom()
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = undefined
  restoreDom?.()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

async function render(ui: ReactNode) {
  if (!root) {
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  }
  await act(async () => root?.render(ui))
}

const fruitItems = [
  <SelectItem key="apple" value="apple">
    Apple
  </SelectItem>,
  <SelectItem key="banana" value="banana">
    Banana
  </SelectItem>,
  <SelectItem key="cherry" value="cherry">
    Cherry
  </SelectItem>,
]

function FruitSelect({
  onChange,
  disabled = false,
}: {
  onChange?: (value: string) => void
  disabled?: boolean
}) {
  const [value, setValue] = useState('apple')
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        onChange?.(next)
        setValue(next)
      }}
    >
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{fruitItems}</SelectContent>
    </Select>
  )
}

function trigger() {
  return document.querySelector<HTMLButtonElement>('[role="combobox"]')
}

function listbox() {
  // Closed lists may stay mounted for typeahead but must be hidden and inert.
  return (
    [...document.querySelectorAll<HTMLElement>('[role="listbox"]')].find(
      (list) => !list.closest('[hidden], [inert]'),
    ) ?? null
  )
}

async function press(key: string, target = document.activeElement) {
  await act(async () => {
    target?.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    )
    // Let focus settle after positioning or closing a popup.
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

async function pointer(type: string, target: Element) {
  await act(async () => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerType: 'mouse',
      }),
    )
    // Dispatch the compatibility events that a browser synthesizes for mice.
    if (type === 'pointerdown' || type === 'pointerup') {
      target.dispatchEvent(
        new MouseEvent(type === 'pointerdown' ? 'mousedown' : 'mouseup', {
          bubbles: true,
          cancelable: true,
          button: 0,
        }),
      )
    }
    if (type === 'pointerdown') {
      await new Promise(requestAnimationFrame)
    }
    if (type === 'pointerup') {
      target.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          button: 0,
          detail: 1,
        }),
      )
    }
  })
}

async function openWithKeyboard() {
  const combobox = trigger()
  if (!combobox) throw new Error('Missing select trigger')
  await act(async () => combobox.focus())
  await press('ArrowDown', combobox)
  // The selected option takes focus once the list has been positioned.
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('role')).toBe('option'),
  )
  return combobox
}

test('the trigger and its list expose combobox and listbox semantics', async () => {
  await render(<FruitSelect />)
  const combobox = trigger()

  expect(combobox?.getAttribute('aria-expanded')).toBe('false')
  await openWithKeyboard()

  const list = listbox()
  expect(combobox?.getAttribute('aria-expanded')).toBe('true')
  expect(combobox?.getAttribute('aria-controls')).toBe(list?.id)
  const options = Array.from(
    list?.querySelectorAll('[role="option"]') ?? [],
  ).map((option) => [option.textContent, option.getAttribute('aria-selected')])
  expect(options).toEqual([
    ['Apple', 'true'],
    ['Banana', 'false'],
    ['Cherry', 'false'],
  ])
})

test('arrow keys move through the list and Enter picks an option', async () => {
  const onChange = vi.fn<(value: string) => void>()
  await render(<FruitSelect onChange={onChange} />)
  const combobox = await openWithKeyboard()

  expect(document.activeElement?.textContent).toBe('Apple')
  await press('ArrowDown')
  expect(document.activeElement?.textContent).toBe('Banana')
  await press('Enter')

  expect(onChange).toHaveBeenCalledExactlyOnceWith('banana')
  expect(listbox()).toBeNull()
  expect(document.activeElement).toBe(combobox)
  expect(combobox.textContent).toBe('Banana')
})

test('typing jumps to the first option starting with that letter', async () => {
  const onChange = vi.fn<(value: string) => void>()
  await render(<FruitSelect onChange={onChange} />)
  await openWithKeyboard()

  await press('c')
  expect(document.activeElement?.textContent).toBe('Cherry')
  await press('Enter')

  expect(onChange).toHaveBeenCalledExactlyOnceWith('cherry')
})

test('Escape closes the list without a pick and returns focus', async () => {
  const onChange = vi.fn<(value: string) => void>()
  await render(<FruitSelect onChange={onChange} />)
  const combobox = await openWithKeyboard()

  await press('Escape')

  expect(listbox()).toBeNull()
  expect(document.activeElement).toBe(combobox)
  expect(onChange).not.toHaveBeenCalled()
  expect(combobox.textContent).toBe('Apple')
})

test('a mouse press opens the list and a click on an option picks it', async () => {
  const onChange = vi.fn<(value: string) => void>()
  await render(<FruitSelect onChange={onChange} />)
  const combobox = trigger()
  if (!combobox) throw new Error('Missing select trigger')

  await pointer('pointerdown', combobox)
  await pointer('pointerup', combobox)
  const cherry = findOption('Cherry')
  expect(cherry).toBeDefined()
  if (!cherry) return
  await pointer('pointermove', cherry)
  await pointer('pointerdown', cherry)
  await pointer('pointerup', cherry)

  expect(onChange).toHaveBeenCalledExactlyOnceWith('cherry')
  expect(listbox()).toBeNull()
  expect(combobox.textContent).toBe('Cherry')
})

const outerLayers: Record<
  string,
  (props: {
    open: boolean
    setOpen: (open: boolean) => void
    children: ReactNode
  }) => ReactNode
> = {
  Sheet: ({ open, setOpen, children }) => (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent>
        <SheetTitle>Outer sheet</SheetTitle>
        <SheetDescription>Holds a select</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  ),
  Dialog: ({ open, setOpen, children }) => (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>{children}</DialogContent>
    </Dialog>
  ),
}

test.each(Object.keys(outerLayers))(
  'Escape inside a %s closes the list first and the layer second',
  async (layer) => {
    const OuterLayer = outerLayers[layer]
    function Harness() {
      const [open, setOpen] = useState(true)
      return (
        <OuterLayer open={open} setOpen={setOpen}>
          <FruitSelect />
        </OuterLayer>
      )
    }
    await render(<Harness />)
    const combobox = await openWithKeyboard()

    await press('Escape')
    expect(listbox()).toBeNull()
    expect(trigger()).toBe(combobox)
    expect(document.activeElement).toBe(combobox)

    await press('Escape')
    expect(trigger()).toBeNull()
  },
)

test('the open list carries the scoped theme of its subtree', async () => {
  await render(
    <div data-theme="dark">
      <FruitSelect />
    </div>,
  )
  await openWithKeyboard()

  expect(listbox()?.closest('[data-theme]')?.getAttribute('data-theme')).toBe(
    'dark',
  )
})

function ValueSelect({
  value,
  placeholder,
}: {
  value?: string
  placeholder?: string
}) {
  return (
    <Select value={value} placeholder={placeholder}>
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{fruitItems}</SelectContent>
    </Select>
  )
}

test('the closed trigger shows the placeholder, the label, or an unknown value', async () => {
  await render(<ValueSelect placeholder="Pick a fruit" />)
  expect(trigger()?.textContent).toBe('Pick a fruit')

  await render(<ValueSelect value="banana" placeholder="Pick a fruit" />)
  expect(trigger()?.textContent).toBe('Banana')

  await render(<ValueSelect value="" placeholder="Pick a fruit" />)
  expect(trigger()?.textContent).toBe('Pick a fruit')

  // A saved value whose item is not offered (yet) still reads as something.
  await render(<ValueSelect value="durian" placeholder="Pick a fruit" />)
  expect(trigger()?.textContent).toBe('durian')
})

test('a value whose item drops out of the list keeps its last label', async () => {
  function SearchedSelect({ offered }: { offered: string[] }) {
    return (
      <Select value="banana">
        <SelectTrigger aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {fruitItems.filter((item) => offered.includes(String(item.key)))}
        </SelectContent>
      </Select>
    )
  }

  await render(<SearchedSelect offered={['apple', 'banana']} />)
  expect(trigger()?.textContent).toBe('Banana')

  // A search that no longer matches the selected item must not reveal its id.
  await render(<SearchedSelect offered={['apple']} />)
  expect(trigger()?.textContent).toBe('Banana')
})

test('a select inside a form never reports a value nobody picked', async () => {
  const onChange = vi.fn<(value: string) => void>()
  function FormSelect({ value }: { value: string }) {
    return (
      <form>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger aria-label="Fruit">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>{fruitItems}</SelectContent>
        </Select>
      </form>
    )
  }

  await render(<FormSelect value="apple" />)
  // Options can arrive after the value, e.g. a saved model while models load.
  await render(<FormSelect value="durian" />)
  await render(<FormSelect value="banana" />)

  expect(onChange).not.toHaveBeenCalled()
  expect(trigger()?.textContent).toBe('Banana')
})

test('a disabled select can be neither opened nor changed', async () => {
  const onChange = vi.fn<(value: string) => void>()
  await render(<FruitSelect onChange={onChange} disabled />)
  const combobox = trigger()
  if (!combobox) throw new Error('Missing select trigger')

  expect(combobox.disabled).toBe(true)
  await act(async () => {
    combobox.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  await pointer('pointerdown', combobox)
  // Typeahead (first, before a space joins its buffer) and opening keys must
  // not reach the value either.
  for (const key of ['b', 'ArrowDown', 'Enter', ' ']) {
    await press(key, combobox)
  }

  expect(listbox()).toBeNull()
  expect(onChange).not.toHaveBeenCalled()
  expect(combobox.textContent).toBe('Apple')
})

test('disabling an open select closes its list', async () => {
  const onChange = vi.fn<(value: string) => void>()
  await render(<FruitSelect onChange={onChange} />)
  await openWithKeyboard()

  await render(<FruitSelect onChange={onChange} disabled />)

  expect(listbox()).toBeNull()
  expect(trigger()?.disabled).toBe(true)
  expect(onChange).not.toHaveBeenCalled()
})

test('a select in a native modal keeps its options inside the dialog', async () => {
  const native = stubNativeDialog()
  const onChange = vi.fn<(value: string) => void>()
  try {
    await render(
      <Dialog open onOpenChange={() => {}}>
        <DialogContent modal>
          <FruitSelect onChange={onChange} />
        </DialogContent>
      </Dialog>,
    )
    await openWithKeyboard()
    expect(listbox()?.closest('dialog')).toBe(document.querySelector('dialog'))
    await press('ArrowDown')
    await press('Enter')
    expect(onChange).toHaveBeenCalledWith('banana')
    expect(trigger()?.textContent).toBe('Banana')
  } finally {
    await act(async () => root?.unmount())
    root = undefined
    await new Promise((resolve) => setTimeout(resolve, 0))
    native.restore()
  }
})

test('a select targets its nearest dialog and removes the popup on unmount', async () => {
  await render(
    <>
      <dialog open id="unrelated-dialog" />
      <dialog open id="outer-dialog">
        <dialog open id="inner-dialog">
          <FruitSelect />
        </dialog>
      </dialog>
    </>,
  )
  await openWithKeyboard()
  expect(listbox()?.closest('dialog')?.id).toBe('inner-dialog')
  await act(async () => root?.render(null))
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(listbox()).toBeNull()
})

test('a scoped portal container inside the dialog keeps priority and appearance', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }))
  try {
    await render(
      <dialog open id="scoped-dialog">
        <ScopedTheme theme="dark" density="compact">
          <FruitSelect />
        </ScopedTheme>
      </dialog>,
    )
    await openWithKeyboard()
    const scope = document.querySelector('#scoped-dialog > [data-theme="dark"]')
    expect(scope).not.toBeNull()
    expect(scope?.contains(listbox())).toBe(true)
    expect(
      listbox()?.closest('[data-density]')?.getAttribute('data-density'),
    ).toBe('compact')
  } finally {
    await act(async () => root?.unmount())
    root = undefined
    await new Promise((resolve) => setTimeout(resolve, 0))
    vi.unstubAllGlobals()
  }
})

test('a filtered group keeps the selected ID, updates its label and never restores the initial value', async () => {
  const picked = vi.fn()
  const view = (value: string, label?: string) => (
    <form>
      <Select name="fruit" value={value} onValueChange={picked}>
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>In season</SelectLabel>
            {fruitItems[0]}
            <>
              {label && (
                <SelectItem value="banana">
                  <span>{label}</span>
                </SelectItem>
              )}
            </>
          </SelectGroup>
        </SelectContent>
      </Select>
    </form>
  )
  const formValues = () =>
    new FormData(document.querySelector('form')!).getAll('fruit')
  await render(view('apple', 'Banana'))
  expect(formValues()).toEqual(['apple'])
  await openWithKeyboard()
  expect(
    listbox()?.querySelector('[role="group"]')?.getAttribute('aria-labelledby'),
  ).toBeTruthy()
  await render(view('banana', 'Banana'))
  await render(view('banana'))
  expect(trigger()?.textContent).toBe('Banana')
  expect(formValues()).toEqual(['banana'])
  await render(view('banana', '香蕉'))
  expect(trigger()?.textContent).toBe('香蕉')
  expect(formValues()).toEqual(['banana'])
  await render(view('missing'))
  expect(trigger()?.textContent).toBe('missing')
  expect(formValues()).toEqual(['missing'])
  expect(picked).not.toHaveBeenCalled()
})

test('closed typeahead respects disabled options and does not submit the form', async () => {
  const picked = vi.fn()
  const submit = vi.fn()
  await render(
    <form onSubmit={submit}>
      <Select value="apple" onValueChange={picked}>
        <SelectTrigger aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem disabled value="berry">
            Berry
          </SelectItem>
          {fruitItems}
        </SelectContent>
      </Select>
    </form>,
  )
  await act(async () => {
    trigger()?.focus()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  await press('b')
  expect(picked).toHaveBeenCalledExactlyOnceWith('banana')
  expect(trigger()?.textContent).toBe('Apple')
  expect(submit).not.toHaveBeenCalled()
})

test('disabling only the trigger while results load closes the popup and excludes the field', async () => {
  const picked = vi.fn()
  const view = (busy: boolean) => (
    <form>
      <Select name="fruit" value="apple" onValueChange={picked}>
        <SelectTrigger aria-label="Fruit" disabled={busy}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{fruitItems}</SelectContent>
      </Select>
    </form>
  )
  await render(view(false))
  await openWithKeyboard()
  await render(view(true))
  expect(trigger()?.disabled).toBe(true)
  expect(listbox()).toBeNull()
  expect(new FormData(document.querySelector('form')!).has('fruit')).toBe(false)
  expect(picked).not.toHaveBeenCalled()
})
