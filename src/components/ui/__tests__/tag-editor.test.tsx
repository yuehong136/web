import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { TagEditor, type TagEditorProps } from '../tag-editor'
import { createReactHarness } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
let tags: string[]
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

function Surface({ start, ...props }: TagEditorProps & { start: string[] }) {
  const [value, setValue] = useState(start)
  const change = (next: string[]) => {
    tags = next
    setValue(next)
  }
  return <TagEditor {...props} value={value} onChange={change} />
}
const input = () => document.querySelector('input')!
const add = () =>
  [...document.querySelectorAll('button')].find(
    (button) => button.textContent === 'Add',
  )!
const open = async (start: string[] = [], props: TagEditorProps = {}) => {
  tags = start
  await render(<Surface start={start} {...props} />)
  await act(async () => add().click())
}
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input(), text)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
const press = (key: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    input().dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, ...init }),
    )
  })
const paste = async (text: string) => {
  const event = Object.assign(
    new Event('paste', { bubbles: true, cancelable: true }),
    { clipboardData: { getData: () => text } },
  )
  await act(async () => input().dispatchEvent(event))
  return event.defaultPrevented
}

it('adds a tag once, however often it was entered', async () => {
  await open(['丙'])
  await type('甲；乙;甲; 丙 ;')
  await press('Enter')
  expect(tags).toEqual(['丙', '甲', '乙'])
  expect(document.activeElement).toBe(add())
})

it('keeps the last word when the input is left', async () => {
  await open()
  await type('Apple, Inc.')
  await act(async () => input().blur())
  expect(tags).toEqual(['Apple, Inc.'])
})

it('marks the last tag with one Backspace and removes it with the next', async () => {
  await open(['one', 'two'])
  await type('t')
  await press('Backspace')
  expect(document.querySelector('output')!.textContent).toBe('')
  await type('')
  await press('Backspace')
  expect(tags).toEqual(['one', 'two'])
  expect(document.querySelector('output')!.textContent).toContain('two')
  // Any other key takes the mark back, and a held key only marks.
  await press('ArrowLeft')
  expect(document.querySelector('output')!.textContent).toBe('')
  await press('Backspace')
  await press('Backspace', { repeat: true })
  expect(tags).toEqual(['one', 'two'])
  await press('Backspace')
  expect(tags).toEqual(['one'])
  expect(document.activeElement).toBe(input())
})

it('makes tags of a pasted list and goes on', async () => {
  await open(['a'])
  await type('x')
  input().setSelectionRange(1, 1)
  expect(await paste('1, b，c；a;d\r\ne、b\n')).toBe(true)
  expect(tags).toEqual(['a', 'x1', 'b', 'c', 'd', 'e'])
  expect(input().value).toBe('')
  // One word is text like any other.
  expect(await paste('alone')).toBe(false)
  expect(tags).toHaveLength(6)
  // The same word twice is a list, of one tag.
  expect(await paste('f，f')).toBe(true)
  expect(tags.slice(6)).toEqual(['f'])
})

it('splits sentences at line ends and semicolons only', async () => {
  await open([], { splitCommas: false })
  expect(await paste('Who, and when?')).toBe(false)
  await paste('Who, and when?\nWhy, then?；How?')
  expect(tags).toEqual(['Who, and when?', 'Why, then?', 'How?'])
})

it('stops at the limit', async () => {
  await open(['a'], { maxTags: 3 })
  await paste('b,c,d')
  expect(tags).toEqual(['a', 'b', 'c'])
})

it('leaves the keys to an input method that is composing', async () => {
  await open(['one'])
  await type('zhong')
  await press('Enter', { isComposing: true })
  await press('Enter', { keyCode: 229 } as KeyboardEventInit)
  expect(input().value).toBe('zhong')
  await type('')
  await press('Backspace', { isComposing: true })
  await press('Backspace', { isComposing: true })
  await press('Escape', { isComposing: true })
  expect(input()).not.toBeNull()
  expect(tags).toEqual(['one'])
})

it('takes the mark back for text that comes from an input method', async () => {
  await open(['one'])
  await press('Backspace')
  await press('Process', { keyCode: 229 } as KeyboardEventInit)
  await type('zhong')
  await type('')
  await press('Backspace')
  expect(tags).toEqual(['one'])
})
