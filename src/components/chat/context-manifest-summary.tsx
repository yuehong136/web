import { memo, type ReactNode } from 'react'
import { BookOpen, Boxes, LockKeyhole, Plug, CircleMinus } from 'lucide-react'
import { ModelIdentity } from '@/components/models/model-identity'
import {
  ContextCard,
  useContextCardDismiss,
} from '@/components/patterns/chat/context-card'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import type {
  ContextManifest,
  ContextResource,
} from '@/lib/ai-workspace/contracts'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { cn } from '@/lib/utils'

export interface ContextManifestSummaryProps {
  manifest: ContextManifest
  className?: string
  children?: ReactNode
  onRemove?: (resource: ContextResource) => void
  /** Render only while inspecting this answer. Observations never alter its submission. */
  activity?: ReactNode
}

const icons = { app: Boxes, tool: Plug, knowledgeBase: BookOpen }

function ResourceName({ resource }: { resource: ContextResource }) {
  if (resource.kind === 'model') {
    return (
      <ModelIdentity
        reference={resource.id}
        label={resource.label}
        provider={resource.provider}
      />
    )
  }
  const Icon = resource.kind === 'file' ? null : icons[resource.kind]
  return (
    <span className="inline-flex min-w-0 items-center gap-space-sm">
      {Icon ? (
        <span className="grid size-5.5 shrink-0 place-items-center rounded-radius-sm bg-sunken text-fg-muted">
          <Icon className="size-icon-sm" aria-hidden />
        </span>
      ) : (
        <FileKindTile name={resource.label} size="sm" />
      )}
      <span className="min-w-0 [overflow-wrap:anywhere]">{resource.label}</span>
    </span>
  )
}

function ResourceGroup({
  resources,
  onRemove,
}: {
  resources: readonly ContextResource[]
  onRemove?: ContextManifestSummaryProps['onRemove']
}) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const dismiss = useContextCardDismiss()
  if (!resources.length) return null
  const inherited = resources[0].origin === 'inherited'
  return (
    <div
      className={
        inherited ? 'rounded-radius-lg bg-sunken/60 py-space-xs' : undefined
      }
    >
      {inherited && (
        <div className="flex items-center gap-space-xs px-space-sm py-space-xs text-xs text-fg-muted">
          <LockKeyhole aria-hidden className="size-icon-xs" />
          {t('inherited')}
        </div>
      )}
      <ul className="flex flex-col gap-space-xs">
        {resources.map((resource) => {
          const { kind, id, label, availability } = resource
          const removable =
            onRemove &&
            !inherited &&
            (kind === 'app' || kind === 'tool' || kind === 'file')
          return (
            <li
              key={`${kind}:${id}`}
              className="flex min-h-8 min-w-0 items-center justify-between gap-space-sm rounded-radius-md px-space-sm py-space-2xs"
              data-context-origin={resource.origin}
              data-context-availability={availability}
            >
              <ResourceName resource={resource} />
              <span className="flex shrink-0 items-center gap-space-xs text-xs text-fg-muted">
                <span
                  className={cn(
                    availability === 'failed' && 'text-danger-fg',
                    availability === 'preparing' && 'text-ai-fg',
                  )}
                >
                  {availability === 'unknown' ? t(kind) : t(availability)}
                  {availability === 'unknown' && (
                    <span className="sr-only"> · {t('unknown')}</span>
                  )}
                </span>
                {removable && (
                  <Button
                    type="button"
                    aria-label={t('removeResource', { name: label })}
                    size="icon-sm"
                    variant="ghost"
                    className="-me-space-xs size-7 rounded-radius-full hover:bg-danger-soft hover:text-danger-fg pointer-coarse:size-9"
                    onKeyDown={(event) => {
                      // Focus moves to the next item. A held key must not delete it.
                      if (event.repeat && event.key === 'Enter')
                        event.preventDefault()
                    }}
                    onClick={(event) => {
                      const controls = Array.from(
                        event.currentTarget
                          .closest('ul')!
                          .querySelectorAll('button'),
                      )
                      const index = controls.indexOf(event.currentTarget)
                      const neighbor =
                        controls[index + 1] ?? controls[index - 1]
                      if (neighbor) neighbor.focus({ preventScroll: true })
                      else dismiss(true)
                      onRemove(resource)
                    }}
                  >
                    <CircleMinus aria-hidden className="size-icon-sm" />
                  </Button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Resolve groups only inside an open card, independently of streaming activity. */
const Resources = memo(function Resources({
  resources,
  onRemove,
}: Pick<ContextManifest, 'resources'> &
  Pick<ContextManifestSummaryProps, 'onRemove'>) {
  return (
    <>
      <ResourceGroup
        resources={resources.filter((item) => item.origin === 'turn')}
        onRemove={onRemove}
      />
      <ResourceGroup
        resources={resources.filter((item) => item.origin === 'inherited')}
      />
    </>
  )
})

/** A selection or submission describes scope. Only this answer's events can attest to use. */
export const ContextManifestSummary = memo(function ContextManifestSummary({
  manifest: { stage, resources },
  className,
  children,
  onRemove,
  activity,
}: ContextManifestSummaryProps) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  if (!resources.length) return children ?? null
  return (
    <ContextCard
      className={className}
      stage={stage}
      label={t('context')}
      title={t(stage)}
      attribution={children}
      count={resources.length}
    >
      <Resources
        resources={resources}
        onRemove={stage === 'selected' ? onRemove : undefined}
      />
      {stage === 'submitted' && activity}
      <p className="px-space-sm py-space-xs text-xs leading-relaxed text-fg-subtle">
        {t(stage === 'submitted' ? 'snapshotNotice' : 'selectionNotice')}
      </p>
    </ContextCard>
  )
})
