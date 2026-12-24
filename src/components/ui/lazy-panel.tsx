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
import { cn } from './utils'

/** A failed import is cached on the lazy component. Replace that component
 * on retry, without remounting the dialog, the conversation or the draft.
 *
 * `preload()` fetches the code ahead of use and never rejects. A panel whose
 * code is there renders at once, without going through Suspense: React keeps a
 * placeholder it has shown for 300 ms, also when the code arrives sooner. */
export function lazyPanel<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  placeholder?: ReactNode,
  /** For the "loading" and "failed, retry" messages. */
  messageClassName?: string,
) {
  let loaded: ComponentType<Props> | undefined
  const loadPanel = async () => {
    const module = await load()
    loaded = module.default
    return module
  }
  const create = () => loaded ?? lazy(loadPanel)
  const preload = async () => {
    if (loaded) return
    try {
      await loadPanel()
    } catch {
      // Opening the panel tries again and offers a retry.
    }
  }
  function AsyncPanel(props: Props) {
    const { t } = useTranslation()
    const [Panel, setPanel] = useState(create)
    return (
      <ErrorBoundary
        fallback={(retry) => (
          <output
            className={cn(
              'inline-flex items-center gap-space-xs text-sm text-fg-muted',
              messageClassName,
            )}
          >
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
              <output
                className={cn(
                  'inline-flex min-w-20 flex-col gap-space-sm text-sm text-fg-muted',
                  messageClassName,
                )}
              >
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
  return Object.assign(AsyncPanel, { preload })
}
