import { Suspense, use, useState } from 'react'
import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, type ButtonProps } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import type { VersionDialogProps } from './index'

const loadWorkspace = () => import('./index')
const preload = () => {
  void loadWorkspace().catch(() => undefined)
}

export function VersionTrigger({
  onOpen,
  ...props
}: ButtonProps & { onOpen: () => void }) {
  return (
    <Button
      {...props}
      type="button"
      aria-haspopup="dialog"
      onFocus={preload}
      onPointerEnter={preload}
      onClick={(event) => {
        // WebKit does not focus a button activated by touch or pointer.
        event.currentTarget.focus({ preventScroll: true })
        onOpen()
      }}
    />
  )
}

function Workspace({
  module,
  options,
}: {
  module: ReturnType<typeof loadWorkspace>
  options: VersionDialogProps
}) {
  const { VersionDialog } = use(module)
  return <VersionDialog key={options.canvasId} {...options} />
}

/** Keep the named modal and its focus owner mounted while the editor loads. */
export function VersionEntry(props: VersionDialogProps) {
  const { t } = useTranslation()
  const [workspace, setWorkspace] = useState(loadWorkspace)
  return (
    <Dialog open onOpenChange={(open) => !open && props.hideModal?.()}>
      <DialogContent
        size="2xl"
        modal
        className="max-h-[calc(100dvh-2rem)] max-w-5xl overflow-hidden"
      >
        <DialogHeader className="px-space-md pb-space-sm sm:px-space-lg">
          <DialogTitle className="flex min-w-0 items-center gap-space-sm">
            <History
              aria-hidden
              className="size-icon-md shrink-0 text-fg-muted"
            />
            <span className="shrink-0">
              {t(
                props.pipeline
                  ? 'agent.delivery.version.history'
                  : 'agent.delivery.checkpoint.title',
              )}
            </span>
            <span
              className="truncate border-s border-line ps-space-sm text-sm font-normal text-fg-muted"
              title={props.title}
            >
              {props.title}
            </span>
          </DialogTitle>
        </DialogHeader>
        <ErrorBoundary
          fallback={(reset) => (
            <div
              role="alert"
              className="flex min-h-60 items-center justify-center gap-space-sm text-sm text-fg-muted"
            >
              {t('agent.delivery.checkpoint.listFailed')}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setWorkspace(loadWorkspace())
                  reset()
                }}
              >
                {t('common.retry')}
              </Button>
            </div>
          )}
        >
          <Suspense
            fallback={
              <output className="grid h-[min(38rem,76dvh)] place-items-center text-sm text-fg-muted">
                {t('agent.delivery.checkpoint.loading')}
              </output>
            }
          >
            <Workspace module={workspace} options={props} />
          </Suspense>
        </ErrorBoundary>
      </DialogContent>
    </Dialog>
  )
}
