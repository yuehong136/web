import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '@/themes/appearance'
import {
  rowInView,
  scrollTopOfRow,
  type ChatScrollMemory,
  type ChatScrollPosition,
} from './chat-scroll-position'

/** Distance from the end of the content, in px, that still counts as "at the latest". */
const LATEST_THRESHOLD_PX = 48
/** Room left above an anchored question. */
const ANCHOR_OFFSET_PX = 16
/** Content after a question taller than this means it already has an answer. */
const ANSWERED_PX = 48
/** Longest a smooth scroll of ours is waited for when `scrollend` never comes. */
const SMOOTH_SCROLL_MAX_MS = 1000

/** Marks each question in a thread; the last match is the newest one. */
export const CHAT_ANCHOR_SELECTOR = '[data-turn-id]'
/**
 * Space kept below the newest turn so its question can sit at the top while
 * the answer is still short. Render an element matching
 * `CHAT_ANCHOR_SPACE_SELECTOR` after the content with
 * `height: var(--chat-anchor-space, 0px)`; the value is set on that element.
 * Custom properties inherit, so on the scroll container every change while an
 * answer streams would restyle the whole thread.
 */
export const CHAT_ANCHOR_SPACE_VAR = '--chat-anchor-space'
export const CHAT_ANCHOR_SPACE_SELECTOR = '[data-chat-anchor-space]'

/**
 * - `anchor`: the newest question sits near the top and the answer grows
 *   below it; streaming never moves the view.
 * - `follow`: stays at the latest content (history just loaded, or the reader
 *   jumped back to the latest).
 * - `read`: the reader scrolled up from `follow`; nothing moves until they
 *   come back to the latest or press the jump button.
 */
type ScrollMode = 'anchor' | 'follow' | 'read'

export interface ChatScrollFollowOptions {
  /**
   * Changes when the newest question changes. While a reply is pending (or
   * the question has no answer yet) it is anchored to the top; otherwise —
   * e.g. a conversation loaded from history — the view jumps to the latest.
   */
  anchorKey?: string | number | null
  /** A reply is being prepared or streamed. */
  pending?: boolean
  anchorSelector?: string
  /**
   * Keeps the reader's place while the log is not on screen. Read once, when
   * the log appears, and written when it goes. Must be a stable value.
   */
  memory?: ChatScrollMemory
}

export interface ChatScrollFollow {
  /** Callback refs: the scroll container and the element holding the messages. */
  containerRef: (element: HTMLElement | null) => void
  contentRef: (element: HTMLElement | null) => void
  container: HTMLElement | null
  /** The end of the content is in view (the jump button is hidden). */
  isFollowing: boolean
  /** Content arrived below the view since the reader left the latest. */
  hasNewContent: boolean
  scrollToLatest: (behavior?: ScrollBehavior) => void
}

/**
 * Single scroll owner for a chat log, in the way current chat products work:
 * a new question is anchored near the top and its answer streams in below
 * without dragging the view; loaded history opens at the latest message; a
 * reader who scrolls up is never disturbed; a button returns to the latest,
 * after which the view follows. Size changes are observed (streamed text,
 * images, tables, a resized viewport) instead of re-scrolling on render, and
 * nothing moves while the reader is selecting text.
 */
export function useChatScrollFollow({
  anchorKey,
  pending = false,
  anchorSelector = CHAT_ANCHOR_SELECTOR,
  memory,
}: ChatScrollFollowOptions = {}): ChatScrollFollow {
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [content, setContent] = useState<HTMLElement | null>(null)
  const containerElement = useRef<HTMLElement | null>(null)
  const contentElement = useRef<HTMLElement | null>(null)
  const mode = useRef<ScrollMode>('follow')
  const anchor = useRef<HTMLElement | null>(null)
  /** Where the view was put for the anchored question; null once it is the reader's. */
  const anchorTop = useRef<number | null>(null)
  const space = useRef(0)
  /**
   * A question was just placed and its rows may not have had their first
   * layout: with `content-visibility` they count as a placeholder until then.
   */
  const reserving = useRef(false)
  const spaceElement = useRef<HTMLElement | null>(null)
  const lastScrollTop = useRef(0)
  /** Document bottom relative to the top of the view, independent of composer height. */
  const contentBottom = useRef(0)
  const pointerDown = useRef(false)
  /** When our own smooth scroll started; its in-between positions are not the reader's. */
  const smoothSince = useRef<number | null>(null)
  /**
   * The row to keep in its old place until the reader does something. Rows
   * take their real height, and long answers their charts and outline, only
   * some time after the log has appeared.
   */
  const returning = useRef<ChatScrollPosition['row']>(undefined)
  const pendingRef = useRef(pending)
  const deferredResize = useRef<{ height: number; check: () => void } | null>(
    null,
  )
  const attachedKey = useRef<{
    key: ChatScrollFollowOptions['anchorKey']
  } | null>(null)
  const [isFollowing, setIsFollowing] = useState(true)
  const [hasNewContent, setHasNewContent] = useState(false)

  const containerRef = useCallback((element: HTMLElement | null) => {
    containerElement.current = element
    setContainer(element)
  }, [])
  const contentRef = useCallback((element: HTMLElement | null) => {
    contentElement.current = element
    setContent(element)
  }, [])

  const setSpace = useCallback((value: number) => {
    const next = Math.max(0, Math.ceil(value))
    if (next === space.current) return
    space.current = next
    const element = containerElement.current
    if (!element) return
    if (!spaceElement.current?.isConnected)
      spaceElement.current = element.querySelector<HTMLElement>(
        CHAT_ANCHOR_SPACE_SELECTOR,
      )
    // Without a spacer element the container itself carries the value.
    const target = spaceElement.current ?? element
    target.style.setProperty(CHAT_ANCHOR_SPACE_VAR, `${next}px`)
  }, [])

  /**
   * Bottom of the real content in scroll coordinates, anchor space excluded.
   * Measured on the content element: `scrollHeight` never drops below the
   * viewport, so it can't tell how short a short thread is.
   */
  const endOf = useCallback((element: HTMLElement) => {
    const body = contentElement.current
    if (!body?.isConnected) return element.scrollHeight - space.current
    const padding =
      Number.parseFloat(getComputedStyle(element).paddingBottom) || 0
    return (
      body.getBoundingClientRect().bottom -
      element.getBoundingClientRect().top +
      element.scrollTop +
      padding
    )
  }, [])
  const latestTop = useCallback(
    (element: HTMLElement) =>
      Math.max(0, endOf(element) - element.clientHeight),
    [endOf],
  )

  const gapBelow = useCallback(
    (element: HTMLElement) =>
      endOf(element) - (element.scrollTop + element.clientHeight),
    [endOf],
  )
  const syncLatest = useCallback(
    (element: HTMLElement) => {
      const gap = gapBelow(element)
      contentBottom.current = gap + element.clientHeight
      const atLatest = gap <= LATEST_THRESHOLD_PX
      setIsFollowing(atLatest)
      if (atLatest) setHasNewContent(false)
      return atLatest
    },
    [gapBelow],
  )

  const scrollTo = useCallback(
    (element: HTMLElement, top: number, behavior: ScrollBehavior) => {
      const resolved = prefersReducedMotion() ? 'auto' : behavior
      smoothSince.current = resolved === 'smooth' ? performance.now() : null
      if (typeof element.scrollTo === 'function')
        element.scrollTo({ top, behavior: resolved })
      else element.scrollTop = top
      if (resolved === 'auto') lastScrollTop.current = element.scrollTop
    },
    [],
  )

  /** Keeps enough space below the anchored question; returns its target. */
  const layoutAnchor = useCallback(
    (element: HTMLElement) => {
      const question = anchor.current
      if (!question?.isConnected) return null
      const target = Math.max(
        0,
        question.getBoundingClientRect().top -
          element.getBoundingClientRect().top +
          element.scrollTop -
          ANCHOR_OFFSET_PX,
      )
      const exact = target + element.clientHeight - endOf(element)
      // Measured against placeholder rows the thread can turn out shorter
      // than it looks now. A scroller left with nothing to scroll goes back
      // to the top and nothing would bring the question back, so a viewport
      // of room (always enough) is kept until the rows are laid out.
      setSpace(
        reserving.current ? Math.max(exact, element.clientHeight) : exact,
      )
      return target
    },
    [endOf, setSpace],
  )

  /**
   * Puts the question back where it was when rows above it change height: a
   * row laid out for the first time (`content-visibility` gives it a
   * placeholder height until then), a late image. Only while the view is
   * still where it was put: once the reader scrolls, it is theirs.
   */
  const holdAnchor = useCallback(
    (element: HTMLElement) => {
      const target = layoutAnchor(element)
      const put = anchorTop.current
      if (target === null || put === null || Math.abs(target - put) < 1)
        return false
      const smooth = smoothSince.current !== null
      if (!smooth && Math.abs(lastScrollTop.current - put) > 1) {
        anchorTop.current = null
        return false
      }
      anchorTop.current = target
      scrollTo(element, target, smooth ? 'smooth' : 'auto')
      return true
    },
    [layoutAnchor, scrollTo],
  )

  const scrollToLatest = useCallback(
    (behavior: ScrollBehavior = 'auto') => {
      const element = containerElement.current
      returning.current = undefined
      mode.current = 'follow'
      anchor.current = null
      anchorTop.current = null
      setHasNewContent(false)
      setIsFollowing(true)
      if (element) scrollTo(element, latestTop(element), behavior)
    },
    [latestTop, scrollTo],
  )

  /**
   * Places the newest question: anchored near the top while its reply is
   * pending (or it has none yet), otherwise the view opens at the latest.
   */
  const settle = useCallback(
    (element: HTMLElement, behavior: ScrollBehavior, anchored = false) => {
      deferredResize.current = null
      const questions = element.querySelectorAll<HTMLElement>(anchorSelector)
      const question = questions[questions.length - 1]
      const answered =
        !question ||
        endOf(element) -
          (question.getBoundingClientRect().bottom -
            element.getBoundingClientRect().top +
            element.scrollTop) >
          ANSWERED_PX
      if (question && (anchored || pendingRef.current || !answered)) {
        returning.current = undefined
        mode.current = 'anchor'
        anchor.current = question
        // The view is heading to the new question, which is the latest.
        setHasNewContent(false)
        setIsFollowing(true)
        // Until the resize that follows the new rows' first layout.
        reserving.current = typeof ResizeObserver !== 'undefined'
        const target = layoutAnchor(element)
        anchorTop.current = target
        if (target !== null) scrollTo(element, target, behavior)
        return
      }
      setSpace(0)
      scrollToLatest()
    },
    [anchorSelector, endOf, layoutAnchor, scrollTo, scrollToLatest, setSpace],
  )

  /** Opens the log where the reader left it; false when that place is gone. */
  const resume = useCallback(
    (element: HTMLElement, position: ChatScrollPosition | null) => {
      const top = position?.row && scrollTopOfRow(element, position.row)
      if (position?.at === 'read' && typeof top === 'number') {
        mode.current = 'read'
        returning.current = position.row
        scrollTo(element, top, 'auto')
        syncLatest(element)
        return true
      }
      if (!position || position.anchorKey !== attachedKey.current?.key)
        return false
      if (position.at === 'anchor') settle(element, 'auto', true)
      else if (position.at === 'follow') scrollToLatest()
      return position.at !== 'read'
    },
    [scrollTo, scrollToLatest, settle, syncLatest],
  )
  useLayoutEffect(() => {
    if (!container || !memory) return
    // Anywhere on the page: controls beside the log scroll it too.
    const onInput = () => {
      returning.current = undefined
    }
    const inputs = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const
    const options = { capture: true, passive: true }
    for (const type of inputs) window.addEventListener(type, onInput, options)
    return () => {
      for (const type of inputs)
        window.removeEventListener(type, onInput, options)
      const put = mode.current === 'anchor' ? anchorTop.current : null
      // A collapsing reasoning panel can clamp the view by as much as the gap.
      const anchored =
        put !== null &&
        (smoothSince.current !== null ||
          Math.abs(container.scrollTop - put) <= ANCHOR_OFFSET_PX)
      memory.write({
        anchorKey: attachedKey.current?.key,
        at: anchored ? 'anchor' : mode.current === 'follow' ? 'follow' : 'read',
        row: returning.current ?? rowInView(container),
      })
    }
  }, [container, memory])

  const isSelecting = useCallback(() => {
    if (pointerDown.current) return true
    const selection = document.getSelection()
    return Boolean(
      selection &&
      !selection.isCollapsed &&
      containerElement.current?.contains(selection.anchorNode),
    )
  }, [])

  useLayoutEffect(() => {
    pendingRef.current = pending
    // Finishing a stream need not produce a new ResizeObserver delivery.
    if (!pending && attachedKey.current?.key === anchorKey)
      deferredResize.current?.check()
  }, [pending, anchorKey])

  // Observers and listeners. The first attach settles before paint: a
  // conversation opens at the latest message, a just-sent first question is
  // anchored.
  useLayoutEffect(() => {
    if (!container) return
    if (!attachedKey.current) {
      attachedKey.current = { key: anchorKey }
      if (!resume(container, memory?.read() ?? null)) settle(container, 'auto')
    }
    const smoothScrolling = () =>
      smoothSince.current !== null &&
      performance.now() - smoothSince.current < SMOOTH_SCROLL_MAX_MS
    let width = container.clientWidth
    let height = container.clientHeight
    // Measure before the native action or React handler runs, including
    // clicks generated by Enter / Space. Account for only the disclosure's
    // own growth so simultaneous answer deltas still count as new content.
    let disclosure: {
      section: HTMLElement
      trigger: Element
      height: number
    } | null = null
    const isExpanded = (section: HTMLElement, trigger: Element) =>
      section instanceof HTMLDetailsElement
        ? section.open
        : (trigger.getAttribute('aria-expanded') ??
            trigger.getAttribute('aria-pressed')) === 'true'
    const onDisclosure = (event: MouseEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return
      const trigger = event.target.closest(
        'summary, [data-slot="trace-collapsible-trigger"], [data-slot="code-block-fold-button"], [data-slot="code-block-wrap-button"]',
      )
      if (!trigger) return
      const section = trigger.closest<HTMLElement>(
        'details, [data-slot="trace-collapsible"], [data-slot="code-block"]',
      )
      if (!section) return
      disclosure = isExpanded(section, trigger)
        ? null
        : { section, trigger, height: section.getBoundingClientRect().height }
      // Toggling wrapping on short lines may change no dimensions. Never
      // attribute subsequently streamed code to an old click.
      if (disclosure && section.dataset.slot === 'code-block') {
        const clicked = disclosure
        requestAnimationFrame(() => {
          if (
            disclosure === clicked &&
            section.getBoundingClientRect().height === clicked.height
          )
            disclosure = null
        })
      }
    }
    const expandedHeight = () => {
      if (!disclosure) return 0
      const { section, trigger, height } = disclosure
      disclosure = null
      if (!section.isConnected || !isExpanded(section, trigger)) return 0
      const current = section.getBoundingClientRect().height
      if (section.dataset.slot === 'trace-collapsible') {
        const panel = section.querySelector(
          ':scope > [data-slot="trace-collapsible-content"]',
        )
        // A height transition produces a sequence of resize observations.
        if (
          panel?.hasAttribute('data-starting-style') ||
          panel
            ?.getAnimations?.()
            .some((animation) => animation.playState === 'running')
        ) {
          disclosure = { section, trigger, height: current }
        }
      }
      return Math.max(0, current - height)
    }
    const onResize = () => {
      // Sizes are observed after layout: the rows are at their real height.
      reserving.current = false
      // New content is content that arrived below the view. A taller thread
      // alone does not say so: rows above the view that are laid out for the
      // first time (`content-visibility`) make it taller too, and the
      // browser's scroll anchoring moves the view along with them.
      const expanded = expandedHeight()
      const bottom = endOf(container) - container.scrollTop
      const grew =
        width === container.clientWidth &&
        bottom > contentBottom.current + expanded + 1
      // The final row and a taller composer may share a layout. The end
      // must fit in the old view, even including that last row. While the
      // reply streams, keep the question anchored across drag steps.
      const deferred = deferredResize.current
      const available = deferred?.height ?? height
      const fitsOriginalView =
        mode.current === 'anchor' &&
        anchorTop.current !== null &&
        Math.abs(container.scrollTop - anchorTop.current) < 1 &&
        width === container.clientWidth &&
        !expanded &&
        bottom <= available + 1 &&
        available > container.clientHeight &&
        !isSelecting()
      deferredResize.current =
        fitsOriginalView && pendingRef.current
          ? { height: available, check: onResize }
          : null
      // After streaming, don't move a reader who is still at the latest.
      const clippedAnswer =
        fitsOriginalView &&
        bottom > container.clientHeight + (deferred ? LATEST_THRESHOLD_PX : 1)
      width = container.clientWidth
      height = container.clientHeight
      // Keep the newly opened section under the reader's pointer/focus.
      if (
        expanded > 0 &&
        mode.current === 'follow' &&
        bottom > container.clientHeight
      )
        mode.current = 'read'
      if (returning.current) {
        const top = scrollTopOfRow(container, returning.current)
        if (top !== null) scrollTo(container, top, 'auto')
      } else if (clippedAnswer && !pendingRef.current) {
        setSpace(0)
        scrollToLatest()
      } else if (mode.current === 'anchor') holdAnchor(container)
      else if (mode.current === 'follow' && !isSelecting())
        scrollTo(container, latestTop(container), 'auto')
      if (smoothScrolling()) {
        contentBottom.current = endOf(container) - container.scrollTop
        return
      }
      const atLatest = syncLatest(container)
      if (!atLatest && grew && mode.current !== 'follow') setHasNewContent(true)
    }
    const onScroll = () => {
      // The browser clamping or re-anchoring the view after rows above the
      // question changed height is not the reader scrolling.
      if (mode.current === 'anchor' && holdAnchor(container)) return
      const top = container.scrollTop
      // Mid-way through our own smooth scroll: wait for where it lands, so
      // the jump button doesn't flicker on the way.
      if (smoothScrolling()) {
        lastScrollTop.current = top
        contentBottom.current = endOf(container) - container.scrollTop
        return
      }
      const movedUp = top < lastScrollTop.current
      lastScrollTop.current = top
      if (returning.current) return
      const atLatest = syncLatest(container)
      // Scrolling up, or the browser clamping after content shrank (e.g. a
      // collapsing reasoning panel), stops following; coming back resumes it.
      if (mode.current === 'follow' && movedUp && !atLatest)
        mode.current = 'read'
      else if (mode.current === 'read' && atLatest && !movedUp)
        mode.current = 'follow'
    }
    const onScrollEnd = () => {
      if (smoothSince.current === null) return
      smoothSince.current = null
      lastScrollTop.current = container.scrollTop
      syncLatest(container)
    }
    // The reader taking over ends our smooth scroll.
    const onTakeOver = () => {
      smoothSince.current = null
    }
    const onPointerDown = () => {
      pointerDown.current = true
      onTakeOver()
    }
    const onPointerUp = () => {
      pointerDown.current = false
    }
    container.addEventListener('scroll', onScroll, { passive: true })
    container.addEventListener('scrollend', onScrollEnd)
    container.addEventListener('click', onDisclosure, true)
    container.addEventListener('wheel', onTakeOver, { passive: true })
    container.addEventListener('touchstart', onTakeOver, { passive: true })
    container.addEventListener('keydown', onTakeOver)
    container.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    let observer: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize)
      observer.observe(container)
      if (content) observer.observe(content)
    }
    return () => {
      container.removeEventListener('scroll', onScroll)
      container.removeEventListener('scrollend', onScrollEnd)
      container.removeEventListener('click', onDisclosure, true)
      container.removeEventListener('wheel', onTakeOver)
      container.removeEventListener('touchstart', onTakeOver)
      container.removeEventListener('keydown', onTakeOver)
      container.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      deferredResize.current = null
      observer?.disconnect()
    }
    // anchorKey is read once, on the first attach.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    container,
    content,
    endOf,
    holdAnchor,
    isSelecting,
    latestTop,
    memory,
    resume,
    scrollTo,
    settle,
    setSpace,
    scrollToLatest,
    syncLatest,
  ])

  // A new question: anchor it while its reply is pending, else jump to latest.
  useLayoutEffect(() => {
    const element = containerElement.current
    if (!element || !attachedKey.current) return
    if (attachedKey.current.key === anchorKey) return
    attachedKey.current = { key: anchorKey }
    settle(element, 'smooth')
  }, [anchorKey, settle])

  return {
    containerRef,
    contentRef,
    container,
    isFollowing,
    hasNewContent,
    scrollToLatest,
  }
}
