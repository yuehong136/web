import {
  lazy,
  Suspense,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { Skeleton } from '@/components/ui/skeleton'

/** A failed import is cached on the lazy component. Replace that component
 * on retry, without remounting the dialog, the conversation or the draft. */
export function lazyPanel<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  placeholder?: ReactNode,
) {
  let loaded: ComponentType<Props> | undefined
  const create = () =>
    loaded ??
    lazy(async () => {
      const module = await load()
      loaded = module.default
      return module
    })
  return function AsyncPanel(props: Props) {
    const { t } = useTranslation()
    const [Panel, setPanel] = useState(create)
    return (
      <ErrorBoundary
        fallback={(retry) => (
          <output className="inline-flex items-center gap-space-xs text-sm text-fg-muted">
            {t('common.failed')}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPanel(create)
                retry()
              }}
            >
              {t('common.retry')}
            </Button>
          </output>
        )}
      >
        <Suspense
          fallback={
            placeholder ?? (
              <output className="inline-flex min-w-20 flex-col gap-space-sm text-sm text-fg-muted">
                {t('common.loading')}
                <Skeleton lines={2} />
              </output>
            )
          }
        >
          <Panel {...props} />
        </Suspense>
      </ErrorBoundary>
    )
  }
}
