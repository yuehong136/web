import * as React from 'react'
import { Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BrandGlyph } from '@/components/layout/brand-glyph'
import { BrandMark } from '@/components/layout/brand-mark'
import { Button, buttonVariants } from '@/components/ui/button'
import { supportedLocales, type ProductLocale } from '@/locales/i18n'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui'
import { Theme, setTheme, useIsDarkTheme } from '@/themes'

/** Language and light/dark: the two choices a signed-out visitor can make. */
const FrameControls = () => {
  const { t } = useTranslation()
  const language = useUIStore((state) => state.language)
  const setLanguage = useUIStore((state) => state.setLanguage)
  const dark = useIsDarkTheme()
  return (
    <div className="flex items-center gap-space-2xs">
      {/* eslint-disable-next-line jsx-a11y/no-onchange -- Switch language in place on keyboard selection. No navigation or focus change. */}
      <select
        aria-label={t('layout.sidebar.language')}
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          'w-auto max-w-36 cursor-pointer bg-transparent pr-8',
        )}
        value={language}
        onChange={(event) =>
          setLanguage(event.currentTarget.value as ProductLocale)
        }
      >
        {supportedLocales.map((locale) => (
          <option key={locale.code} lang={locale.code} value={locale.code}>
            {locale.nativeLabel}
          </option>
        ))}
      </select>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('auth.frame.toggleTheme')}
        onClick={() => setTheme(dark ? Theme.LIGHT : Theme.DARK)}
      >
        {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      </Button>
    </div>
  )
}

interface ConversationFrameProps extends React.PropsWithChildren {
  /** Desktop shell window; the composition is the same, only marked. */
  desktop: boolean
  /** Turns the glyph's core while the page waits on the server or Feishu. */
  busy?: boolean
  footer?: React.ReactNode
}

/**
 * Sign-in as a short conversation: the brand glyph, one sentence that says
 * where things stand, and the next step under it. Shared by sign-in, registration
 * and Feishu's callback so users keep their language and theme controls.
 */
export const ConversationFrame: React.FC<ConversationFrameProps> = ({
  desktop,
  busy = false,
  footer,
  children,
}) => (
  <div
    className="flex min-h-dvh flex-col bg-canvas ai-halo"
    data-auth-frame={desktop ? 'desktop' : 'web'}
  >
    <header className="flex items-center justify-between gap-space-base px-space-base py-space-sm sm:px-space-lg">
      <BrandMark />
      <FrameControls />
    </header>
    <main className="flex flex-1 flex-col items-center px-space-base pt-space-2xl pb-space-2xl sm:pt-[12vh]">
      <div className="flex w-full max-w-xl flex-col items-center gap-space-lg">
        <BrandGlyph
          state={busy ? 'thinking' : 'idle'}
          className="size-11 text-fg"
        />
        {children}
      </div>
    </main>
    {footer ? (
      <footer className="flex flex-wrap items-center justify-center gap-x-space-lg gap-y-space-xs px-space-base pb-space-lg text-xs text-fg-subtle">
        {footer}
      </footer>
    ) : null}
  </div>
)

/** The page's one sentence and, under it, what it means. */
export const ConversationHeading = ({
  title,
  description,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  className?: string
}) => (
  <div
    className={cn(
      'flex flex-col items-center gap-space-sm text-center',
      className,
    )}
  >
    <h1
      className="text-2xl font-semibold tracking-tight text-balance text-fg sm:text-3xl"
      tabIndex={-1}
      data-conversation-heading
    >
      {title}
    </h1>
    {description ? (
      <p className="max-w-lg text-sm text-pretty text-fg-subtle">
        {description}
      </p>
    ) : null}
  </div>
)

/** A row of next steps; the first one is primary. */
export const ConversationActions = ({
  children,
  className,
}: React.PropsWithChildren<{ className?: string }>) => (
  <div
    className={cn(
      'flex flex-wrap items-center justify-center gap-space-sm',
      className,
    )}
  >
    {children}
  </div>
)
