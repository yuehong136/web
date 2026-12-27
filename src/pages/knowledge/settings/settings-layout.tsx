import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown } from 'lucide-react'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { useSlidingIndicator } from '@/components/ui/use-sliding-indicator'
import '@/components/ui/sliding-indicator.css'
import { useReducedMotionPreference } from '@/themes'
import './settings.css'

/** The groups of the settings, in order. */
export type SettingsSectionName = 'basic' | 'parsing' | 'retrieval'
const SECTIONS: readonly SettingsSectionName[] = [
  'basic',
  'parsing',
  'retrieval',
]

const sectionElement = (name: SettingsSectionName) =>
  document.querySelector<HTMLElement>(`[data-settings-section="${name}"]`)

/** A section counts as read once it has come this far up the view. */
const READING_LINE = 0.3

/**
 * The section being read: the last one that has passed the reading line. At
 * the end of the page it is the last one, which may be too short to get there.
 */
function useSectionInView(root: RefObject<HTMLElement | null>) {
  const [current, setCurrent] = useState(SECTIONS[0])
  useEffect(() => {
    const element = root.current
    if (!element) return
    const read = () => {
      const { scrollTop, clientHeight, scrollHeight } = element
      const line =
        element.getBoundingClientRect().top + clientHeight * READING_LINE
      const atEnd =
        scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1
      const reached = SECTIONS.findLast(
        (name) =>
          atEnd ||
          (sectionElement(name)?.getBoundingClientRect().top ?? Infinity) <=
            line,
      )
      setCurrent(reached ?? SECTIONS[0])
    }
    element.addEventListener('scroll', read, { passive: true })
    return () => element.removeEventListener('scroll', read)
  }, [root])
  return current
}

/**
 * The settings as one column, with an index of its sections: a list beside it
 * where there is room, a menu above it where there is not.
 */
export function SettingsLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const reduced = useReducedMotionPreference()
  const root = useRef<HTMLElement>(null)
  const jumped = useRef<HTMLElement | null>(null)
  const current = useSectionInView(root)
  const marker = useSlidingIndicator<HTMLSpanElement>('[aria-current]')
  const label = t('knowledge.settings.sections.index')

  /** Scrolls to a section, and returns its heading, where reading goes on. */
  const scrollTo = (name: SettingsSectionName) => {
    const section = sectionElement(name)
    section?.scrollIntoView({
      block: 'start',
      behavior: reduced ? 'auto' : 'smooth',
    })
    return section?.querySelector('h2') ?? null
  }
  const entries = SECTIONS.map((name) => ({
    name,
    title: t(`knowledge.settings.sections.${name}`),
    state: name === current ? ('location' as const) : undefined,
  }))

  return (
    <section
      ref={root}
      aria-label={t('knowledge.settings.formLabel')}
      data-scroll-root="settings-body"
      className="settings-body scroll-area min-h-0 min-w-0 flex-1 overflow-y-auto"
    >
      <nav
        aria-label={label}
        className="settings-index-bar px-space-sm sm:px-space-lg"
      >
        <ActionMenu>
          <ActionMenuTrigger className="group flex min-h-[var(--control-height-lg)] items-center gap-space-xs px-space-sm text-sm font-medium text-fg focus-ring-inset">
            {entries.find(({ state }) => state)?.title}
            <ChevronDown
              aria-hidden="true"
              className="size-icon-sm text-fg-subtle transition-transform duration-(--motion-panel) group-data-popup-open:rotate-180"
            />
          </ActionMenuTrigger>
          <ActionMenuContent
            align="start"
            finalFocus={() => {
              const heading = jumped.current
              jumped.current = null
              return heading ?? true
            }}
          >
            {entries.map(({ name, title, state }) => (
              <ActionMenuItem
                key={name}
                aria-current={state}
                onSelect={() => {
                  jumped.current = scrollTo(name)
                }}
              >
                {title}
                {state ? (
                  <Check aria-hidden="true" className="ml-auto size-icon-sm" />
                ) : null}
              </ActionMenuItem>
            ))}
          </ActionMenuContent>
        </ActionMenu>
      </nav>
      <div className="settings-layout px-space-md py-space-lg sm:px-space-xl">
        <nav aria-label={label} className="settings-index">
          {entries.map(({ name, title, state }) => (
            <button
              key={name}
              type="button"
              aria-current={state}
              onClick={() => scrollTo(name)?.focus({ preventScroll: true })}
              className="min-h-[var(--control-height-sm)] rounded-radius-sm px-space-md text-start text-sm text-fg-muted focus-ring transition-colors hover:text-fg aria-[current]:font-medium aria-[current]:text-fg"
            >
              {title}
            </button>
          ))}
          <span
            ref={marker}
            hidden
            aria-hidden="true"
            className="sliding-indicator settings-index-marker"
          />
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  )
}

/** A titled group of the settings, one stop of the index. */
export function SettingsSection({
  name,
  children,
}: {
  name: SettingsSectionName
  children: ReactNode
}) {
  const { t } = useTranslation()
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      data-settings-section={name}
      className="settings-section space-y-space-lg"
    >
      <header className="space-y-space-2xs">
        {/* The index moves the focus here. */}
        <h2
          id={headingId}
          tabIndex={-1}
          className="text-base font-semibold text-fg outline-hidden"
        >
          {t(`knowledge.settings.sections.${name}`)}
        </h2>
        <p className="text-sm text-fg-muted">
          {t(`knowledge.settings.sections.${name}Note`)}
        </p>
      </header>
      {children}
    </section>
  )
}
