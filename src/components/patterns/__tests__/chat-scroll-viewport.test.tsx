import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { CHAT_ANCHOR_SPACE_VAR } from '@/hooks/use-chat-scroll-follow'
import { setAppearance } from '@/themes/appearance'
import { ChatScrollViewport } from '../chat/chat-scroll-viewport'

class TestResizeObserver {
  static instances = new Set<TestResizeObserver>()
  constructor(private callback: ResizeObserverCallback) {
    TestResizeObserver.instances.add(this)
  }
  observe = () => undefined
  unobserve = () => undefined
  disconnect = () => {
    TestResizeObserver.instances.delete(this)
  }
  static notify() {
    for (const observer of TestResizeObserver.instances) {
      observer.callback([], observer as unknown as ResizeObserver)
    }
  }
}

/**
 * A small layout model of the scroll container: `contentHeight` is the
 * messages, the anchor space comes from the CSS variable the hook sets, and
 * each question sits at a fixed offset in the content.
 */
const CLIENT_HEIGHT = 400
const QUESTION_HEIGHT = 40
let root: Root
let host: HTMLDivElement
let contentHeight = 0
let scrollTop = 0
let questions: { id: string; top: number }[] = []
let behaviors: (ScrollBehavior | undefined)[] = []

const log = () => host.querySelector<HTMLDivElement>('[role="log"]')!
const jumpButton = () =>
  host.querySelector<HTMLButtonElement>('[data-chat-jump-to-latest]')
const space = () =>
  Number.parseFloat(
    host
      ?.querySelector<HTMLElement>('[data-chat-anchor-space]')
      ?.style.getPropertyValue(CHAT_ANCHOR_SPACE_VAR) ?? '',
  ) || 0
// Like a browser: never less than the viewport.
const viewportHeight = () => log()?.clientHeight ?? CLIENT_HEIGHT
const scrollHeight = () => Math.max(viewportHeight(), contentHeight + space())
const clamp = (top: number) =>
  Math.min(Math.max(0, top), Math.max(0, scrollHeight() - viewportHeight()))
/** Where the newest question is in the viewport, in px from its top. */
const questionInView = () => questions.at(-1)!.top - scrollTop

const render = async ({ pending = false } = {}) => {
  await act(async () =>
    root.render(
      <ChatScrollViewport
        anchorKey={questions.at(-1)?.id ?? null}
        pending={pending}
      >
        {questions.map((question) => (
          <p key={question.id} data-turn-id={question.id}>
            {question.id}
          </p>
        ))}
      </ChatScrollViewport>,
    ),
  )
}

const resize = async (height: number) => {
  contentHeight = height
  await act(async () => TestResizeObserver.notify())
}

const userScrollTo = async (top: number) => {
  scrollTop = clamp(top)
  await act(async () => log().dispatchEvent(new Event('scroll')))
}

/** History of `height` px whose last question has an answer below it. */
const loadHistory = async (height: number) => {
  questions = [{ id: 'q1', top: height - 300 }]
  contentHeight = height
  await render()
  await resize(height)
}

/** Sends a question at the end of the content; its reply is pending. */
const send = async (id: string) => {
  questions = [...questions, { id, top: contentHeight }]
  contentHeight += QUESTION_HEIGHT
  await render({ pending: true })
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', TestResizeObserver)
  await setProductLanguage('zh-CN')
  contentHeight = 0
  scrollTop = 0
  questions = []
  behaviors = []
  Object.defineProperties(HTMLElement.prototype, {
    scrollTop: {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = clamp(value)
      },
    },
    scrollHeight: { configurable: true, get: scrollHeight },
    clientHeight: { configurable: true, get: () => CLIENT_HEIGHT },
    scrollTo: {
      configurable: true,
      value(this: HTMLElement, options: ScrollToOptions) {
        behaviors.push(options.behavior)
        scrollTop = clamp(options.top ?? scrollTop)
        this.dispatchEvent(new Event('scroll'))
        this.dispatchEvent(new Event('scrollend'))
      },
    },
    getBoundingClientRect: {
      configurable: true,
      value(this: HTMLElement) {
        const question = questions.find(
          (item) => item.id === this.dataset.turnId,
        )
        const isContent =
          this.parentElement?.getAttribute('role') === 'log' &&
          !this.hasAttribute('data-chat-anchor-space')
        const [top, height] = question
          ? [question.top - scrollTop, QUESTION_HEIGHT]
          : isContent
            ? [-scrollTop, contentHeight]
            : [0, CLIENT_HEIGHT]
        return DOMRect.fromRect({ x: 0, y: top, width: 600, height })
      },
    },
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  for (const property of [
    'scrollTop',
    'scrollHeight',
    'clientHeight',
    'scrollTo',
    'getBoundingClientRect',
  ]) {
    Reflect.deleteProperty(HTMLElement.prototype, property)
  }
  vi.unstubAllGlobals()
})

describe('loaded conversations', () => {
  it('open at the latest message and follow it', async () => {
    await loadHistory(1000)

    expect(scrollTop).toBe(600)
    expect(log().getAttribute('aria-live')).toBe('polite')
    expect(jumpButton()).toBeNull()

    await resize(1200)
    expect(scrollTop).toBe(800)
  })

  it('switch to another conversation at its latest message', async () => {
    await loadHistory(1000)
    await userScrollTo(100)

    questions = [{ id: 'other', top: 1700 }]
    contentHeight = 2000
    await render()

    expect(scrollTop).toBe(1600)
    expect(space()).toBe(0)
    expect(jumpButton()).toBeNull()
  })
})

describe('a sent question', () => {
  it('is anchored near the top of the view', async () => {
    await loadHistory(1000)
    await send('q2')

    expect(questionInView()).toBe(16)
    expect(behaviors.at(-1)).toBe('smooth')
    // Until the new rows are laid out a viewport of room is kept below.
    expect(space()).toBe(CLIENT_HEIGHT)
    await resize(contentHeight)
    // Room below the short answer keeps the question at the top.
    expect(space()).toBe(984 + CLIENT_HEIGHT - 1040)
    expect(questionInView()).toBe(16)
    expect(jumpButton()).toBeNull()
  })

  it('stays at the top when its own rows turn out shorter than measured', async () => {
    // A new conversation below an opening message. The question and its
    // pending answer are measured as placeholders, 200 px each
    // (`content-visibility`), before their first layout.
    questions = [{ id: 'q1', top: 120 }]
    contentHeight = 120 + 400
    await render({ pending: true })
    expect(questionInView()).toBe(16)

    // Laid out they are 70 px together. With only the measured room the
    // thread would now be shorter than the view, the browser would scroll it
    // to the top, and nothing would bring the question back.
    contentHeight = 120 + 70
    scrollTop = clamp(scrollTop)
    expect(questionInView()).toBe(16)

    await resize(contentHeight)
    expect(questionInView()).toBe(16)
    expect(space()).toBe(104 + CLIENT_HEIGHT - contentHeight)
  })

  it('stays put while its answer streams in, short or long', async () => {
    await loadHistory(1000)
    await send('q2')
    const anchored = scrollTop

    await resize(1200)
    expect(scrollTop).toBe(anchored)
    expect(questionInView()).toBe(16)
    expect(jumpButton()).toBeNull()

    await resize(2400)
    expect(scrollTop).toBe(anchored)
    expect(space()).toBe(0)
    // The answer runs past the view: offer the way down, don't take it.
    expect(jumpButton()?.textContent).toBe('有新内容')
  })

  it('keeps a short answer under its question after streaming ends', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(1150)
    await render({ pending: false })

    expect(questionInView()).toBe(16)
    expect(space()).toBeGreaterThan(0)
  })

  it('anchors the first question of a new conversation', async () => {
    questions = [{ id: 'q1', top: 24 }]
    contentHeight = 64
    await render({ pending: true })
    await resize(1500)

    expect(scrollTop).toBe(8)
    expect(questionInView()).toBe(16)
  })

  it('keeps a steady space while a short first answer streams in', async () => {
    questions = [{ id: 'q1', top: 24 }]
    contentHeight = 64
    await render({ pending: true })
    for (const height of [120, 180, 240, 300]) await resize(height)

    expect(space()).toBe(8 + CLIENT_HEIGHT - 300)
    expect(questionInView()).toBe(16)
    expect(jumpButton()).toBeNull()
  })

  it('stays at the top when rows above it take their real height', async () => {
    await loadHistory(1000)
    await send('q2')
    expect(questionInView()).toBe(16)

    // Rows above were placeholders when the question was measured: they
    // shrink by 100 px, and the browser clamps the view before saying so.
    questions = questions.map((question) => ({
      ...question,
      top: question.top - 100,
    }))
    contentHeight -= 100
    scrollTop = clamp(scrollTop)
    await act(async () => log().dispatchEvent(new Event('scroll')))

    expect(questionInView()).toBe(16)

    // The same change reported by a resize first, rows growing this time.
    questions = questions.map((question) => ({
      ...question,
      top: question.top + 60,
    }))
    await resize(contentHeight + 60)

    expect(questionInView()).toBe(16)
    expect(jumpButton()).toBeNull()
  })

  it('leaves the view to the reader when rows above change after they scrolled', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(2000)
    await userScrollTo(700)

    questions = questions.map((question) => ({
      ...question,
      top: question.top + 60,
    }))
    await resize(2060)

    expect(scrollTop).toBe(700)
  })

  it('does not move when the reader scrolls up during the answer', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(2000)
    await userScrollTo(500)
    await resize(2600)

    expect(scrollTop).toBe(500)
    expect(jumpButton()).not.toBeNull()
  })

  it('keeps the jump button hidden while its smooth scroll is on the way', async () => {
    await loadHistory(1000)
    // A browser animates: the first scroll events land part of the way.
    const animate = vi
      .spyOn(HTMLElement.prototype, 'scrollTo')
      .mockImplementation(function (this: HTMLElement, options) {
        const target = clamp((options as ScrollToOptions).top ?? scrollTop)
        scrollTop = Math.round((scrollTop + target) / 2)
        this.dispatchEvent(new Event('scroll'))
        pendingEnd = () => {
          scrollTop = target
          this.dispatchEvent(new Event('scroll'))
          this.dispatchEvent(new Event('scrollend'))
        }
      })
    let pendingEnd = () => {}
    await send('q2')
    // The answer's header appears while the view is still on its way.
    await resize(1300)

    expect(jumpButton()).toBeNull()

    await act(async () => pendingEnd())
    animate.mockRestore()

    expect(questionInView()).toBe(16)
    expect(jumpButton()).toBeNull()
  })

  it('hides the jump button as soon as a question is sent from mid-thread', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(2400)
    expect(jumpButton()).not.toBeNull()

    vi.spyOn(HTMLElement.prototype, 'scrollTo').mockImplementation(() => {})
    questions = [...questions, { id: 'q3', top: 2400 }]
    contentHeight = 2440
    await render({ pending: true })

    expect(jumpButton()).toBeNull()
  })

  it('jumps instantly when the app setting reduces motion', async () => {
    setAppearance({ motion: 'reduced' })
    try {
      await loadHistory(1000)
      await send('q2')

      expect(behaviors.at(-1)).toBe('auto')
      expect(questionInView()).toBe(16)
    } finally {
      setAppearance({ motion: 'system' })
    }
  })
})

describe('reading earlier messages', () => {
  it('does not call a taller composer or a narrower reading area new content', async () => {
    await loadHistory(1000)
    await userScrollTo(300)
    Object.defineProperty(log(), 'clientHeight', { value: 260 })
    await resize(1000)
    expect(jumpButton()?.textContent).toBe('回到最新')

    Object.defineProperty(log(), 'clientWidth', { value: 320 })
    await resize(1300)
    expect(jumpButton()?.textContent).toBe('回到最新')
    await resize(1500)
    expect(jumpButton()?.textContent).toBe('有新内容')
    expect(scrollTop).toBe(300)
  })

  it.each([0, 100])(
    'keeps an opened disclosure in place with %i px of concurrent answer growth',
    async (answerGrowth) => {
      await loadHistory(1000)
      const section = document.createElement('details')
      const heading = document.createElement('summary')
      heading.textContent = 'Context'
      section.append(heading)
      Object.defineProperty(section, 'getBoundingClientRect', {
        value: () => DOMRect.fromRect({ height: section.open ? 350 : 30 }),
      })
      log().firstElementChild!.append(section)
      await act(async () => heading.click())
      expect(section.open).toBe(true)
      await resize(1320 + answerGrowth)
      expect(scrollTop).toBe(600)
      expect(jumpButton()?.textContent).toBe(
        answerGrowth ? '有新内容' : '回到最新',
      )
      await resize(1550)
      expect(scrollTop).toBe(600)
      expect(jumpButton()?.textContent).toBe('有新内容')
    },
  )

  it.each([0, 100])(
    'keeps a Trace expansion in place across animation frames with %i px of new text',
    async (answerGrowth) => {
      await loadHistory(1000)
      const section = document.createElement('div')
      section.dataset.slot = 'trace-collapsible'
      const trigger = document.createElement('button')
      trigger.dataset.slot = 'trace-collapsible-trigger'
      trigger.setAttribute('aria-expanded', 'false')
      const icon = document.createElement('span')
      trigger.append(icon)
      const panel = document.createElement('div')
      panel.dataset.slot = 'trace-collapsible-content'
      section.append(trigger, panel)
      log().firstElementChild!.append(section)
      let height = 30
      Object.defineProperty(section, 'getBoundingClientRect', {
        value: () => DOMRect.fromRect({ height }),
      })
      trigger.onclick = () => {
        trigger.setAttribute('aria-expanded', 'true')
        panel.setAttribute('data-starting-style', '')
        height += 120
      }
      await act(async () => icon.click())
      await resize(1120)
      expect(scrollTop).toBe(600)
      expect(jumpButton()?.textContent).toBe('回到最新')
      panel.removeAttribute('data-starting-style')
      height += 200
      await resize(1320 + answerGrowth)
      expect(scrollTop).toBe(600)
      expect(jumpButton()?.textContent).toBe(
        answerGrowth ? '有新内容' : '回到最新',
      )
      await resize(1550)
      expect(jumpButton()?.textContent).toBe('有新内容')
    },
  )

  it.each([
    ['wrap', 'aria-pressed', 0],
    ['wrap', 'aria-pressed', 80],
    ['fold', 'aria-expanded', 0],
    ['fold', 'aria-expanded', 80],
  ] as const)(
    'preserves reading position after %s (%s) with %i px of concurrent text',
    async (action, attribute, answerGrowth) => {
      await loadHistory(1000)
      const section = document.createElement('div')
      section.dataset.slot = 'code-block'
      const trigger = document.createElement('button')
      trigger.dataset.slot = `code-block-${action}-button`
      trigger.setAttribute(attribute, 'false')
      section.append(trigger)
      log().firstElementChild!.append(section)
      let height = 200
      Object.defineProperty(section, 'getBoundingClientRect', {
        value: () => DOMRect.fromRect({ height }),
      })
      trigger.onclick = () => {
        trigger.setAttribute(attribute, 'true')
        height += 180
      }
      await act(async () => trigger.click())
      await resize(1180 + answerGrowth)
      expect(scrollTop).toBe(600)
      expect(jumpButton()?.textContent).toBe(
        answerGrowth ? '有新内容' : '回到最新',
      )
      height += 90
      await resize(1270 + answerGrowth)
      expect(jumpButton()?.textContent).toBe('有新内容')
    },
  )

  it('keeps the position when content grows after the reader scrolls up', async () => {
    await loadHistory(1000)
    await userScrollTo(300)

    expect(jumpButton()?.textContent).toBe('回到最新')

    await resize(1500)

    expect(scrollTop).toBe(300)
    expect(jumpButton()?.textContent).toBe('有新内容')
  })

  it('does not call rows laid out above the view new content', async () => {
    await loadHistory(1000)
    await userScrollTo(300)

    // A row above takes its real height; scroll anchoring moves the view
    // by the same amount before the resize is reported.
    scrollTop = 800
    await resize(1500)

    expect(scrollTop).toBe(800)
    expect(jumpButton()?.textContent).toBe('回到最新')

    await resize(1700)

    expect(jumpButton()?.textContent).toBe('有新内容')
  })

  it('returns to the latest message from the jump button and keeps following', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(2400)

    await act(async () => jumpButton()!.click())

    expect(scrollTop).toBe(2000)
    expect(jumpButton()).toBeNull()
    expect(document.activeElement).toBe(log())

    await resize(2700)
    expect(scrollTop).toBe(2300)
  })

  it('only follows again once the reader is back near the latest', async () => {
    await loadHistory(1500)
    await userScrollTo(300)
    await userScrollTo(1000)

    expect(jumpButton()).not.toBeNull()

    await userScrollTo(1060)

    expect(jumpButton()).toBeNull()
    await resize(1800)
    expect(scrollTop).toBe(1400)
  })

  it('keeps reading when shrinking content clamps the view to the end', async () => {
    await loadHistory(3000)
    await userScrollTo(1500)

    // A collapsing panel shrinks the content; the browser clamps scrollTop.
    await resize(1200)
    await userScrollTo(1500)
    await resize(1600)

    expect(scrollTop).toBe(800)
    expect(jumpButton()?.textContent).toBe('有新内容')
  })

  it('does not jump while the reader is selecting text', async () => {
    await loadHistory(1000)
    await act(async () =>
      log().dispatchEvent(new Event('pointerdown', { bubbles: true })),
    )
    await resize(1500)

    expect(scrollTop).toBe(600)

    await act(async () => window.dispatchEvent(new Event('pointerup')))
    await resize(1600)

    expect(scrollTop).toBe(1200)
  })
})

describe('resizing the composer after a short answer', () => {
  const finished = async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(1260)
    await render()
    expect(questionInView()).toBe(16)
    expect(jumpButton()).toBeNull()
  }
  const shrink = async (height: number) => {
    Object.defineProperty(log(), 'clientHeight', {
      value: height,
      configurable: true,
    })
    await resize(contentHeight)
  }

  it('follows the finished answer only when the shorter view would hide its end', async () => {
    await finished()
    await shrink(320)
    expect(questionInView()).toBe(16)
    await shrink(220)
    expect(scrollTop).toBe(1040)
    expect(space()).toBe(0)
    expect(jumpButton()).toBeNull()
    await shrink(160)
    expect(scrollTop).toBe(1100)
    await userScrollTo(830)
    await shrink(130)
    expect(scrollTop).toBe(830)
  })
  it('keeps the first answer when it and the taller composer are laid out together', async () => {
    questions = [{ id: 'q1', top: 24 }]
    contentHeight = 224
    await render({ pending: true })
    await resize(contentHeight)
    await render()
    // A single ResizeObserver delivery includes the final answer row.
    contentHeight = 300
    await shrink(220)
    expect(scrollTop).toBe(80)
    expect(space()).toBe(0)
    expect(jumpButton()).toBeNull()
  })

  it.each(['scroll', 'resize'])(
    'restores the anchor when an attachment placeholder collapses before a %s event',
    async (first) => {
      questions = [{ id: 'q1', top: 24 }]
      contentHeight = 272
      await render({ pending: true })
      await resize(contentHeight)
      expect(scrollTop).toBe(8)
      // The browser clamps to the new end before the spacer can grow.
      contentHeight -= 64
      scrollTop = clamp(scrollTop)
      expect(scrollTop).toBe(0)
      if (first === 'scroll')
        await act(async () => log().dispatchEvent(new Event('scroll')))
      await resize(contentHeight)
      expect(questionInView()).toBe(16)
      await resize(300)
      await render()
      await shrink(220)
      expect(scrollTop).toBe(80)
      expect(jumpButton()).toBeNull()
    },
  )

  it('leaves a reader who scrolled to the top while the anchor was still reachable', async () => {
    questions = [{ id: 'q1', top: 24 }]
    contentHeight = 272
    await render({ pending: true })
    await resize(contentHeight)
    await userScrollTo(0)
    await resize(208)
    await resize(300)
    await render()
    await shrink(220)
    expect(scrollTop).toBe(0)
    expect(jumpButton()).not.toBeNull()
  })

  it('keeps a short answer in view if the attachment loads after the composer grows', async () => {
    await finished()
    await shrink(300)
    expect(questionInView()).toBe(16)
    await resize(1350)
    expect(scrollTop).toBe(1050)
    expect(jumpButton()).toBeNull()
  })

  it('keeps following small drag steps after a finished reply', async () => {
    await finished()
    await shrink(300)
    await shrink(260)
    expect(scrollTop).toBe(1000)
    expect(jumpButton()).toBeNull()
  })

  it('does not follow a late image after the reader scrolls away', async () => {
    await finished()
    await shrink(300)
    await userScrollTo(880)
    await resize(1350)
    expect(scrollTop).toBe(880)
    expect(jumpButton()).not.toBeNull()
  })

  it('waits for the last stream frame even if ending it changes no dimensions', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(1260)
    await shrink(180)
    expect(questionInView()).toBe(16)
    await resize(1300)
    expect(questionInView()).toBe(16)
    await render()
    expect(scrollTop).toBe(1120)
    expect(space()).toBe(0)
    expect(jumpButton()).toBeNull()
  })

  it('retains the original view over small drag steps while streaming', async () => {
    questions = [{ id: 'q1', top: 24 }]
    contentHeight = 300
    await render({ pending: true })
    await resize(contentHeight)
    for (const height of [320, 280, 264, 240, 224]) {
      await shrink(height)
      expect(questionInView()).toBe(16)
    }
    await render()
    expect(scrollTop).toBe(76)
    expect(jumpButton()).toBeNull()
  })

  it('does not transfer a pending resize to the next question', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(1260)
    await shrink(180)
    await send('q3')
    await resize(1550)
    await render()
    expect(questionInView()).toBe(16)
    expect(jumpButton()).not.toBeNull()
  })

  it.each(['scroll', 'selection', 'long reply', 'reflow'])(
    'keeps the reader’s place if %s intervenes before the stream ends',
    async (intervening) => {
      await loadHistory(1000)
      await send('q2')
      await resize(1260)
      await shrink(180)
      const selection = document.getSelection()!
      if (intervening === 'scroll') await userScrollTo(850)
      if (intervening === 'selection')
        selection.selectAllChildren(log().querySelector('[data-turn-id]')!)
      if (intervening === 'long reply') await resize(1700)
      if (intervening === 'reflow') {
        Object.defineProperty(log(), 'clientWidth', { value: 320 })
        await resize(1300)
      }
      await render()
      expect(scrollTop).toBe(intervening === 'scroll' ? 850 : 984)
      selection.removeAllRanges()
    },
  )

  it('leaves a pending reply, an earlier reading position and selected text in place', async () => {
    await loadHistory(1000)
    await send('q2')
    await resize(1200)
    await shrink(180)
    expect(questionInView()).toBe(16)
    await render()
    await shrink(400)
    const selection = document.getSelection()!
    selection.selectAllChildren(log().querySelector('[data-turn-id]')!)
    await shrink(160)
    expect(questionInView()).toBe(16)
    selection.removeAllRanges()
    await shrink(400)
    await userScrollTo(940)
    await shrink(160)
    expect(scrollTop).toBe(940)
  })
})
