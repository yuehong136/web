import { memo, type ReactNode } from 'react'
import { ModelIdentity } from '@/components/models/model-identity'
import { ChevronDown, Layers3 } from 'lucide-react'
import type { ContextManifest } from '@/lib/ai-workspace/contracts'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { cn } from '@/lib/utils'

export interface ContextManifestSummaryProps {
  manifest: ContextManifest
  className?: string
  /** Non-interactive answer attribution, kept on the same line as its scope. */
  children?: ReactNode
}

/**
 * Read-only disclosure: selection/submission never claims server-observed use.
 * Memoised: it sits inside an answer that renders on every streamed frame.
 */
export const ContextManifestSummary = memo(function ContextManifestSummary({
  manifest,
  className,
  children,
}: ContextManifestSummaryProps) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  if (!manifest.resources.length) return children ?? null
  return (
    <details
      className={cn(
        'group/context min-w-0 text-xs text-fg-muted',
        children ? '@container/context' : 'max-w-full open:basis-full',
        className,
      )}
      data-context-stage={manifest.stage}
    >
      <summary className="flex min-h-7 cursor-pointer list-none items-center gap-space-sm rounded-radius-sm focus-ring">
        {children}
        <span className="inline-flex shrink-0 items-center gap-space-xs rounded-radius-full px-space-xs py-space-xs group-open/context:bg-sunken group-hover/context:bg-fill-hover group-hover/context:text-fg">
          <Layers3 className="size-icon-sm" aria-hidden="true" />
          <span
            className={children ? 'sr-only @sm/context:not-sr-only' : undefined}
          >
            {t('context')}
          </span>
          <ChevronDown
            className="size-icon-xs group-open/context:rotate-180"
            aria-hidden="true"
          />
        </span>
      </summary>
      <ContextResources manifest={manifest} />
    </details>
  )
})

/** The attribution glyph can change every frame while this snapshot stays fixed. */
const ContextResources = memo(function ContextResources({
  manifest,
}: Pick<ContextManifestSummaryProps, 'manifest'>) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  return (
    <div className="mt-space-xs max-h-[min(35dvh,18rem)] space-y-space-sm overflow-y-auto overscroll-contain rounded-radius-md bg-sunken p-space-sm">
      <p className="max-w-prose leading-relaxed text-fg-subtle">
        <span className="font-medium text-fg">{t(manifest.stage)}</span>
        {' · '}
        {t(
          manifest.stage === 'submitted' ? 'snapshotNotice' : 'selectionNotice',
        )}
      </p>
      <ul className="space-y-space-sm">
        {manifest.resources.map((resource) => (
          <li
            key={`${resource.kind}:${resource.id}`}
            className="flex flex-wrap items-baseline gap-x-space-sm gap-y-space-xs"
            data-context-origin={resource.origin}
            data-context-availability={resource.availability}
          >
            <span>{t(resource.kind)}</span>
            <span className="min-w-0 font-medium break-words text-fg">
              {resource.kind === 'model' ? (
                <ModelIdentity
                  reference={resource.id}
                  label={resource.label}
                  provider={resource.provider}
                />
              ) : (
                resource.label
              )}
            </span>
            <span className="text-fg-subtle">
              {t(resource.origin)} · {t(resource.availability)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
})
