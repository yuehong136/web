import { useEffect, useId, useRef, type ReactNode } from 'react'
import { FileSearch } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
  COMPOSER_PILL_ON,
} from '@/components/patterns/chat/composer-pill'
import { lazyPanel } from '@/components/ui/lazy-panel'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import type { DocumentScope } from '@/lib/chat/document-scope'
import { whenSettled } from '@/lib/idle'
import { cn } from '@/lib/utils'
import type { DocumentScopeListProps } from './document-scope-list'
import type { AtTrigger } from './use-at-trigger'

const DocumentScopeList = lazyPanel(async () => ({
  default: (await import('./document-scope-list')).DocumentScopeList,
}))
const preload = () => void DocumentScopeList.preload()

/** Chooses the documents of the next questions; also opened by an @ in the draft. */
export function DocumentScopePicker({
  scope,
  trigger,
  onChosen,
  mentions,
  side = 'top',
  disabled = false,
}: {
  scope: DocumentScope
  trigger: AtTrigger
  /** Takes the @ out of the draft. */
  onChosen: () => void
  /** What a typed @ lists instead, where it can name more than documents. */
  mentions?: {
    label: string
    list: (props: DocumentScopeListProps) => ReactNode
  }
  side?: 'top' | 'bottom'
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const popup = useRef<HTMLDivElement>(null)
  const dismissedOutside = useRef(false)
  const { open, typed, setOpen, finalFocus } = trigger
  const count = scope.docIds.length
  // An @ is followed by a name at once.
  useEffect(() => whenSettled(preload), [])
  // A tap on the button should not bring up a keyboard over the list.
  const focusSearch = () =>
    typed || !window.matchMedia?.('(pointer: coarse)').matches
  const list: DocumentScopeListProps = {
    scope,
    focusSearch: focusSearch(),
    onChosen: () => {
      onChosen()
      // One @ stands for one document; the button is for several.
      if (typed) setOpen(false)
    },
    onClose: () => setOpen(false),
  }
  const mixed = typed ? mentions : undefined
  return (
    <Popover
      triggerId={id}
      open={open}
      onOpenChange={(next, event) => {
        dismissedOutside.current =
          !next &&
          (event.reason === 'outside-press' || event.reason === 'focus-out')
        setOpen(next)
      }}
    >
      <PopoverTrigger id={id} asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={
            count
              ? t('chat.scope.labelChosen', { count })
              : t('chat.scope.label')
          }
          aria-keyshortcuts="@"
          title={t('chat.scope.title')}
          onPointerEnter={preload}
          onFocus={preload}
          className={cn(
            COMPOSER_PILL,
            open || count ? COMPOSER_PILL_ON : COMPOSER_PILL_IDLE,
            'px-space-xs sm:px-space-sm',
          )}
        >
          <FileSearch aria-hidden="true" />
          <span className="hidden sm:inline">{t('chat.scope.label')}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={popup}
        aria-label={mixed?.label ?? t('chat.scope.title')}
        align="start"
        side={side}
        sideOffset={8}
        initialFocus={() => {
          dismissedOutside.current = false
          return (
            (focusSearch() && popup.current?.querySelector('input')) ||
            popup.current
          )
        }}
        finalFocus={() => (dismissedOutside.current ? false : finalFocus())}
        className="flex h-[clamp(13rem,36dvh,22rem)] w-[23rem] flex-col overflow-hidden overscroll-contain p-0"
      >
        {mixed ? mixed.list(list) : <DocumentScopeList {...list} />}
      </PopoverContent>
    </Popover>
  )
}
