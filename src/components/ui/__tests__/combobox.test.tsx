import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ScopedTheme } from '@/themes/scoped-theme'
import { Combobox, type ComboboxProps } from '@/components/ui/combobox'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { stubExitAnimations } from './helpers/exit-animations'
import { stubNativeDialog } from './native-dialog'

let root: Root
let container: HTMLDivElement
let native: ReturnType<typeof stubNativeDialog>
const originalScroll = Element.prototype.scrollIntoView
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  Element.prototype.scrollIntoView = () => {}
  native = stubNativeDialog()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  native.restore()
  Element.prototype.scrollIntoView = originalScroll
  vi.unstubAllGlobals()
})

const current = { value: 'saved', label: 'Saved item' }
const result = { value: 'key', label: 'Server match' }
function SearchField(props: Partial<ComboboxProps>) {
  const [value, setValue] = useState(current)
  const [search, setSearch] = useState('')
  return (
    <Combobox
      value={value}
      onValueChange={setValue}
      options={[result]}
      search={search}
      onSearchChange={setSearch}
      debounceMs={10}
      label="Find an item"
      placeholder="Search"
      loadingText="Loading"
      emptyText="Nothing found"
      {...props}
    />
  )
}

function input() {
  return document.querySelector<HTMLInputElement>('input[role="combobox"]')!
}
function listbox() {
  return document.querySelector<HTMLElement>('[role="listbox"]')
}
async function press(key: string, extra: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...extra,
  })
  await act(async () => {
    document.activeElement!.dispatchEvent(event)
  })
  return event
}
async function open() {
  await act(async () => input().focus())
  await press('ArrowDown')
  expect(input().getAttribute('aria-expanded')).toBe('true')
}
async function type(text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input(), text)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function compose(type: 'compositionstart' | 'compositionend') {
  await act(async () => {
    input().dispatchEvent(new CompositionEvent(type, { bubbles: true }))
  })
}
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
}

it('holds IME input until commit, debounces and never submits on Enter', async () => {
  const change = vi.fn()
  const search = vi.fn()
  await act(async () =>
    root.render(<SearchField onSearchChange={search} onValueChange={change} />),
  )
  await open()
  await compose('compositionstart')
  await press('Enter', { isComposing: true })
  expect(change).not.toHaveBeenCalled()
  await type('biao')
  await settle()
  expect(input().getAttribute('aria-busy')).toBe('true')
  expect(listbox()?.querySelector('[role="option"]')).toBeNull()
  expect(search).not.toHaveBeenCalled()
  await type('表')
  await compose('compositionend')
  await type('表格')
  expect((await press('Enter')).defaultPrevented).toBe(true)
  await settle()
  expect(search.mock.calls).toEqual([['表格']])
  expect(change).not.toHaveBeenCalled()
  await press('Escape')
  expect(input().value).toBe(current.label)
  expect(input().selectionStart).toBe(0)
  expect(input().selectionEnd).toBe(current.label.length)
})

it('keeps remote matches which do not contain the query and rejects disabled items', async () => {
  await act(async () =>
    root.render(
      <SearchField
        options={[
          { value: 'off', label: 'Unavailable', disabled: true },
          result,
        ]}
      />,
    ),
  )
  await open()
  await type('alias')
  await settle()
  expect(listbox()?.textContent).toContain(result.label)
  await press('ArrowDown')
  await press('Enter')
  expect(input().value).toBe('alias')
  await press('ArrowDown')
  expect((await press('Enter')).defaultPrevented).toBe(true)
  expect(input().value).toBe(result.label)
  expect(input().getAttribute('aria-expanded')).toBe('false')
})

it('keeps the popup in the nearest scoped native dialog and consumes only the first Escape', async () => {
  const close = vi.fn()
  await act(async () =>
    root.render(
      <Dialog open onOpenChange={close}>
        <DialogContent modal>
          <DialogTitle>Dialog</DialogTitle>
          <ScopedTheme theme="dark" density="compact">
            <SearchField options={[]} />
          </ScopedTheme>
        </DialogContent>
      </Dialog>,
    ),
  )
  await open()
  expect(listbox()?.closest('dialog')?.open).toBe(true)
  expect(
    listbox()?.closest('[data-density]')?.getAttribute('data-density'),
  ).toBe('compact')
  expect(listbox()?.closest('[data-theme]')?.getAttribute('data-theme')).toBe(
    'dark',
  )
  expect(document.querySelector('[role="status"]')?.textContent).toContain(
    'Nothing found',
  )
  await press('Escape')
  expect(close).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(input())
  await press('Escape')
  expect(close).toHaveBeenCalledWith(false)
})

it('reaches a retry action and returns focus before it unmounts', async () => {
  const retry = vi.fn()
  await act(async () =>
    root.render(
      <SearchField
        options={[]}
        error={
          <button type="button" onClick={retry}>
            Retry
          </button>
        }
      />,
    ),
  )
  await open()
  await press('Tab')
  expect(document.activeElement?.textContent).toBe('Retry')
  await press('Tab', { shiftKey: true })
  expect(document.activeElement).toBe(input())
  await press('Tab')
  await act(async () => (document.activeElement as HTMLButtonElement).click())
  expect(retry).toHaveBeenCalledOnce()
  expect(document.activeElement).toBe(input())
  await act(async () => root.render(<SearchField loading />))
  expect(document.querySelector('[role="status"]')?.textContent).toContain(
    'Loading',
  )
  await act(async () => root.render(<SearchField disabled />))
  expect(input().disabled).toBe(true)
  expect(input().getAttribute('aria-expanded')).toBe('false')
})

it('leaves with the results it was showing, not with the reset search', async () => {
  function ServerField() {
    const [search, setSearch] = useState('')
    return (
      <SearchField
        search={search}
        onSearchChange={setSearch}
        options={search ? [result] : [current]}
      />
    )
  }
  const animations = stubExitAnimations()
  try {
    await act(async () => root.render(<ServerField />))
    await open()
    await type('key')
    await settle()
    expect(listbox()?.textContent).toContain('Server match')

    await press('Escape')
    expect(input().getAttribute('aria-expanded')).toBe('false')
    expect(listbox()?.textContent).toContain('Server match')
    expect(listbox()?.textContent).not.toContain('Saved item')
    await animations.finish()
    await vi.waitFor(() => expect(listbox()).toBeNull())
  } finally {
    animations.restore()
  }
})
