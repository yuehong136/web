import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PromptInput, PromptInputTextarea } from '../chat/prompt-input'

// The draft grows with its content. Measuring it resets the height and reads
// it back, which lays out the page around the composer; behind a long thread
// that cost over 200 ms per keystroke. Where the browser sizes fields to
// their content nothing is measured, and elsewhere text added at the end is
// read without the reset.

const FIVE_LINES = ['one', 'two', 'three', 'four', 'five'].join('\n')

let root: Root
let host: HTMLDivElement
let contentHeight = 0
/** The inline height the textarea had each time its content was measured. */
let measuredAt: string[] = []

const textarea = () => host.querySelector('textarea')!
const render = (value: string, manualHeight?: number) =>
  act(async () =>
    root.render(
      <PromptInput onSubmit={() => undefined}>
        <PromptInputTextarea
          manualHeight={manualHeight}
          value={value}
          onChange={() => undefined}
        />
      </PromptInput>,
    ),
  )
const supportFieldSizing = (supported: boolean) =>
  vi.stubGlobal('CSS', {
    supports: (property: string) => supported && property === 'field-sizing',
  })

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  measuredAt = []
  contentHeight = 40
  // jsdom lays nothing out: a line is 20px, the padding 0.
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    lineHeight: '20px',
    fontSize: '16px',
    paddingTop: '0px',
    paddingBottom: '0px',
  } as CSSStyleDeclaration)
  vi.spyOn(
    HTMLTextAreaElement.prototype,
    'scrollHeight',
    'get',
  ).mockImplementation(function (this: HTMLTextAreaElement) {
    measuredAt.push(this.style.height)
    return contentHeight
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('leaves the height to the stylesheet where fields size to their content', async () => {
  supportFieldSizing(true)
  const observer = vi.fn()
  vi.stubGlobal('ResizeObserver', observer)
  await render('')
  expect(observer).not.toHaveBeenCalled()
  contentHeight = 200
  await render(FIVE_LINES + '\n' + FIVE_LINES)
  expect(measuredAt).toEqual([])
  expect(textarea().style.height).toBe('')
  // The row limits reach the stylesheet as custom properties.
  expect(textarea().style.getPropertyValue('--prompt-min-rows')).toBe('2')
  expect(textarea().style.getPropertyValue('--prompt-max-rows')).toBe('7')
})

it('grows for text added at the end without resetting the height', async () => {
  supportFieldSizing(false)
  await render('')
  // The first measurement has nothing to compare with.
  expect(measuredAt[0]).toBe('auto')
  expect(textarea().style.height).toBe('40px')

  measuredAt = []
  contentHeight = 100
  await render(FIVE_LINES)
  expect(measuredAt[0]).toBe('40px')
  expect(textarea().style.height).toBe('100px')

  // Seven rows at most, then the draft scrolls.
  measuredAt = []
  contentHeight = 400
  await render(FIVE_LINES + '\n' + FIVE_LINES + '\n' + FIVE_LINES)
  expect(measuredAt[0]).toBe('100px')
  expect(textarea().style.height).toBe('140px')
  expect(textarea().style.overflowY).toBe('auto')
})

it('measures from scratch when the draft may have become shorter', async () => {
  supportFieldSizing(false)
  for (const next of ['one\ntwo', 'one line replaces five', '']) {
    contentHeight = 100
    await render(FIVE_LINES)
    expect(textarea().style.height).toBe('100px')

    measuredAt = []
    contentHeight = 40
    await render(next)
    expect(measuredAt[0]).toBe('auto')
    expect(textarea().style.height).toBe('40px')
    expect(textarea().style.overflowY).toBe('hidden')
  }
})

it('remeasures a fallback draft on width changes alone and disconnects on unmount', async () => {
  supportFieldSizing(false)
  const disconnect = vi.fn()
  const observe = vi.fn()
  let notify: (width: number) => void
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(resize: ResizeObserverCallback) {
        notify = (width) =>
          resize(
            [
              {
                target: textarea(),
                contentRect: new DOMRect(0, 0, width, contentHeight),
                borderBoxSize: [],
                contentBoxSize: [],
                devicePixelContentBoxSize: [],
              },
            ],
            this,
          )
      }
      observe = observe
      unobserve = vi.fn()
      disconnect = disconnect
    },
  )
  await render('One question that wraps only on a narrow screen')
  expect(observe).toHaveBeenCalledWith(textarea())
  notify!(600)
  measuredAt = []
  contentHeight = 200
  notify!(180)
  expect(textarea().style.height).toBe('140px')
  expect(textarea().style.overflowY).toBe('auto')
  measuredAt = []
  notify!(180)
  expect(measuredAt).toEqual([])
  contentHeight = 40
  notify!(600)
  expect(measuredAt[0]).toBe('auto')
  expect(textarea().style.height).toBe('40px')
  expect(textarea().style.overflowY).toBe('hidden')
  await act(async () => root.render(null))
  expect(disconnect).toHaveBeenCalledOnce()
})

it('leaves line breaks, repeated Enter and IME confirmation to the editor', async () => {
  supportFieldSizing(true)
  const onSubmit = vi.fn()
  await act(async () =>
    root.render(
      <PromptInput onSubmit={onSubmit}>
        <PromptInputTextarea value={FIVE_LINES} onChange={() => {}} />
      </PromptInput>,
    ),
  )
  const enter = async (options: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
      ...options,
    })
    await act(async () => {
      textarea().dispatchEvent(event)
    })
    return event.defaultPrevented
  }
  for (const key of [
    { shiftKey: true },
    { ctrlKey: true },
    { altKey: true },
    { metaKey: true },
    { isComposing: true },
    { keyCode: 229 },
  ]) {
    expect(await enter(key)).toBe(false)
  }
  await act(async () => {
    textarea().dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    )
  })
  expect(await enter()).toBe(false)
  await act(async () => {
    textarea().dispatchEvent(
      new CompositionEvent('compositionend', { bubbles: true }),
    )
  })
  expect(await enter({ repeat: true })).toBe(true)
  expect(onSubmit).not.toHaveBeenCalled()
  expect(await enter()).toBe(true)
  expect(onSubmit).toHaveBeenCalledOnce()
})

it.each([false, true])(
  'leaves manual drafts alone and restores auto sizing (native %s)',
  async (native) => {
    supportFieldSizing(native)
    await render('one')
    measuredAt = []
    contentHeight = 640
    await render('one', 92)
    await render(FIVE_LINES, 92)
    await render(FIVE_LINES + '!', 144)
    expect(measuredAt).toEqual([])
    expect(textarea().style.height).toBe('144px')
    expect(textarea().style.overflowY).toBe('auto')
    expect(textarea().hasAttribute('data-manual-height')).toBe(true)
    contentHeight = 100
    await render(FIVE_LINES + '!')
    expect(textarea().hasAttribute('data-manual-height')).toBe(false)
    expect(textarea().style.height).toBe(native ? '' : '100px')
    expect(textarea().style.overflowY).toBe(native ? '' : 'hidden')
    if (native) expect(measuredAt).toEqual([])
    else expect(measuredAt[0]).toBe('auto')
  },
)
