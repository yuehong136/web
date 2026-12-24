import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase()

export function matchesChoice(
  query: string,
  ...fields: (string | undefined)[]
) {
  const text = normalize(fields.join(' '))
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word))
}

export const PICKER_ITEM =
  'focus-ring flex w-full min-w-0 items-center gap-space-sm rounded-radius-md px-space-sm py-space-sm text-left text-sm text-fg hover:bg-fill-hover focus-visible:bg-fill-hover aria-pressed:bg-accent-soft aria-current:bg-accent-soft'

interface PickerResultsProps {
  label: string
  loading: boolean
  error: boolean
  errorMessage: string
  onRetry: () => unknown
  empty: ReactNode
  children: ReactNode[]
  /** After the rows: where a longer list goes on, or a search still runs. */
  footer?: ReactNode
}

/** Never render an empty-state CTA for a failed request. */
export function PickerResults({
  label,
  loading,
  error,
  errorMessage,
  onRetry,
  empty,
  children,
  footer,
}: PickerResultsProps) {
  const { t } = useTranslation()
  if (loading) {
    return (
      <output className="block space-y-space-sm px-space-sm py-space-base text-sm text-fg-muted">
        {t('common.loading')}
        <Skeleton lines={2} />
      </output>
    )
  }
  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-space-sm px-space-sm py-space-base">
        <p role="alert" className="text-sm text-fg-muted">
          {errorMessage}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void onRetry()}
        >
          {t('common.retry')}
        </Button>
      </div>
    )
  }
  if (!children.length) {
    return (
      <output className="flex flex-col items-center gap-space-xs px-space-sm py-space-lg text-center text-sm text-fg-muted">
        {empty}
      </output>
    )
  }
  return (
    <>
      <ul aria-label={label} className="space-y-space-2xs">
        {children}
      </ul>
      {footer}
    </>
  )
}
