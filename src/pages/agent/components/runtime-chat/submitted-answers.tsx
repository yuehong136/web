import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { toDisplayValue } from '../../features/runtime-workbench/utils'
import type { BeginQuery } from '../../types'
import { jsonInputText } from '../../utils/workflow-input-types'
import { sentAnswers } from './awaiting-answers'

const SHORT_LIST = 3
/** Longer than fits a line of the bubble on a phone. */
const SHORT_TEXT = 40

/** The form a reader sent, folded into the answers that were given. */
export function SubmittedAnswers({ answers }: { answers: BeginQuery[] }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // The form had the focus and is gone, so its answers take it. The composer
  // would bring up the keyboard on a phone.
  const summary = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (sentAnswers.delete(answers) && document.activeElement === document.body)
      summary.current?.focus({ preventScroll: true })
  }, [answers])

  const given = answers.flatMap(({ key, name = key, type, value }) => {
    const text =
      typeof value === 'boolean'
        ? t(value ? 'common.yes' : 'common.no')
        : type === 'object'
          ? jsonInputText(value)
          : toDisplayValue(value)
    return text ? [{ key, name, text }] : []
  })
  const folds =
    given.length > SHORT_LIST ||
    given.some(({ text }) => text.length > SHORT_TEXT || text.includes('\n'))
  return (
    <div
      ref={summary}
      tabIndex={-1}
      // Heard with the focus; the log around it would say it a second time.
      aria-live="off"
      data-submitted-answers
      className="-m-space-xs rounded-radius-sm p-space-xs focus-ring"
    >
      {!given.length && (
        <span className="text-fg-muted">
          {t('agent.runtimePanel.inputForm.nothing')}
        </span>
      )}
      <dl className="space-y-space-2xs empty:hidden">
        {(open ? given : given.slice(0, SHORT_LIST)).map(
          ({ key, name, text }) => (
            <div key={key} className="flex min-w-0 gap-space-sm">
              <dt className="max-w-40 shrink-0 wrap-anywhere text-fg-muted">
                {name}
              </dt>
              <dd
                className={cn(
                  'min-w-0',
                  open ? 'wrap-anywhere whitespace-pre-wrap' : 'truncate',
                )}
              >
                {text}
              </dd>
            </div>
          ),
        )}
      </dl>
      {folds && (
        <button
          type="button"
          aria-expanded={open}
          className="mt-space-xs text-xs text-fg-muted underline-offset-2 hover:text-fg hover:underline"
          onClick={() => setOpen(!open)}
        >
          {open
            ? t('common.collapse')
            : given.length > SHORT_LIST
              ? t('agent.runtimePanel.inputForm.showAll', {
                  total: given.length,
                })
              : t('common.expand')}
        </button>
      )}
    </div>
  )
}
