import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  readOutline,
  titles,
  type Heading,
} from '@/components/chat/answer-headings'
import { useReducedMotionPreference } from '@/themes'

export interface Section extends Heading {
  /** The section's name in the address. */
  anchor: string
}

function nameSections(headings: Heading[]): Section[] {
  const seen = new Map<string, number>()
  return headings.map((heading) => {
    const count = (seen.get(heading.title) ?? 0) + 1
    seen.set(heading.title, count)
    return {
      ...heading,
      anchor: count > 1 ? `${heading.title}-${count}` : heading.title,
    }
  })
}

const readHash = (hash: string) => {
  try {
    return decodeURIComponent(hash.slice(1))
  } catch {
    return ''
  }
}

function scrollTo(
  content: HTMLElement | null,
  index: number,
  behavior: ScrollBehavior,
) {
  const target = content?.querySelectorAll<HTMLElement>(titles)[index]
  target?.scrollIntoView({ block: 'start', behavior })
  return target
}

/** A section is being read once its heading is this near the top, in pixels. */
const READING_LINE = 96

/** Scrolling has come to rest once it has paused this long. */
const REST_MS = 250

/**
 * The sections of the article on screen, the one being read, and that place
 * in the address. Opening such an address goes back to the section.
 */
export function useReadingPosition(
  scroller: RefObject<HTMLElement | null>,
  body: RefObject<HTMLElement | null>,
) {
  const location = useLocation()
  const navigate = useNavigate()
  const reduced = useReducedMotionPreference()
  const [sections, setSections] = useState<Section[]>([])
  const [current, setCurrent] = useState(-1)
  const wanted = useRef('')
  /** The section the reader went to, which may be too short to reach the top. */
  const chosen = useRef(-1)

  const remember = useEffectEvent((anchor: string) => {
    if (readHash(location.hash) === anchor) return
    void navigate(
      { search: location.search, hash: anchor && encodeURIComponent(anchor) },
      { replace: true, preventScrollReset: true },
    )
  })
  const startAt = useEffectEvent(() => readHash(location.hash))

  useEffect(() => {
    const view = scroller.current
    const content = body.current
    if (!view || !content) return
    let found: Section[] = []
    let rest = 0
    let returning = false
    wanted.current = startAt()

    const read = () => {
      const edge = view.getBoundingClientRect().top + READING_LINE
      const elements = content.querySelectorAll<HTMLElement>(titles)
      const atEnd =
        view.scrollTop > 0 &&
        view.scrollTop + view.clientHeight >= view.scrollHeight - 1
      const reached =
        found.find(({ index }) => index === chosen.current) ??
        found.findLast(
          ({ index }) =>
            atEnd || elements[index]?.getBoundingClientRect().top <= edge,
        )
      setCurrent(view.scrollTop > 0 && reached ? reached.index : -1)
      return view.scrollTop > 0 ? (reached?.anchor ?? '') : ''
    }
    const onScroll = () => {
      const anchor = read()
      window.clearTimeout(rest)
      // Going back to a place is not a new place.
      if (!returning) rest = window.setTimeout(() => remember(anchor), REST_MS)
      returning = false
    }
    // The renderer arrives on its own, and highlighting changes the text later.
    const update = () => {
      const next = nameSections(readOutline(content))
      if (
        next.length !== found.length ||
        next.some(({ anchor }, i) => anchor !== found[i].anchor)
      ) {
        found = next
        setSections(next)
      }
      const target = found.find(({ anchor }) => anchor === wanted.current)
      if (target) {
        wanted.current = ''
        const from = view.scrollTop
        scrollTo(content, target.index, 'instant')
        returning = view.scrollTop !== from
      }
    }
    const observer = new MutationObserver(update)
    observer.observe(content, { childList: true, subtree: true })
    view.addEventListener('scroll', onScroll, { passive: true })
    const release = () => {
      chosen.current = -1
    }
    const own = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    for (const event of own)
      view.addEventListener(event, release, { passive: true })
    update()
    return () => {
      observer.disconnect()
      view.removeEventListener('scroll', onScroll)
      for (const event of own) view.removeEventListener(event, release)
      window.clearTimeout(rest)
    }
  }, [body, scroller])

  /** Goes to a section, where reading and the keyboard go on. */
  const jump = (index: number) => {
    chosen.current = index
    const target = scrollTo(body.current, index, reduced ? 'auto' : 'smooth')
    if (!target) return
    setCurrent(index)
    target.tabIndex = -1
    target.focus({ preventScroll: true })
  }
  return { sections, current, jump }
}
