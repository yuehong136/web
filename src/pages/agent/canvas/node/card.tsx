import { cn } from '@/lib/utils'
import { useMemo, type PropsWithChildren } from 'react'
import { useTranslation } from 'react-i18next'
import { Cpu, TriangleAlert } from 'lucide-react'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { resolveLLMValue, selectedModelToolSupport } from '@/stores/model'
import { ProviderLogo } from '@/components/patterns/provider-logo'

type LabelCardProps = {
  className?: string
} & PropsWithChildren &
  React.HTMLAttributes<HTMLElement>

export function LabelCard({ children, className, ...props }: LabelCardProps) {
  return (
    <div
      className={cn(
        'rounded-radius-md border border-line-subtle bg-sunken px-space-sm py-space-xs text-xs leading-5 text-fg-muted',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

/**
 * The node's model: provider logo and name; a missing model reads as an error.
 * With `toolsAttached`, a model registered with tool calling off is marked: a
 * run leaves the node's tools out and answers without them.
 */
export function LLMLabelCard({
  llmId,
  toolsAttached = false,
  hasDefault = false,
}: {
  llmId?: string
  toolsAttached?: boolean
  /** Without a model of its own, the node runs with the default one. */
  hasDefault?: boolean
}) {
  const { t } = useTranslation()
  const { myLLMs } = useFetchMyLLMs()
  const resolvedLlm = useMemo(
    () => resolveLLMValue(myLLMs, llmId, false),
    [llmId, myLLMs],
  )
  const isInvalidLlm = Boolean(llmId) && !resolvedLlm.matched
  const toolsUnused =
    toolsAttached &&
    !isInvalidLlm &&
    selectedModelToolSupport(myLLMs, llmId) === false
  const displayName =
    resolvedLlm.modelName ||
    llmId ||
    t(hasDefault ? 'agent.canvas.defaultModel' : 'flow.selectModel')

  return (
    <LabelCard
      className={cn(
        'flex items-center gap-space-sm',
        isInvalidLlm && 'border-danger-line bg-danger-soft text-danger-fg',
        toolsUnused && 'border-warning-line',
      )}
      title={
        isInvalidLlm
          ? t('agent.canvas.modelUnavailable')
          : toolsUnused
            ? t('agent.canvas.toolsUnsupported.mark')
            : displayName
      }
    >
      {resolvedLlm.providerName ? (
        <ProviderLogo provider={resolvedLlm.providerName} size="xs" />
      ) : (
        <Cpu aria-hidden className="size-icon-xs shrink-0 text-fg-subtle" />
      )}
      <span
        className={cn('min-w-0 flex-1 truncate', !isInvalidLlm && 'text-fg')}
      >
        {displayName}
      </span>
      {toolsUnused && (
        <span data-tools-unsupported className="shrink-0 text-warning-fg">
          <TriangleAlert aria-hidden className="size-icon-xs" />
          <span className="sr-only">
            {t('agent.canvas.toolsUnsupported.mark')}
          </span>
        </span>
      )}
    </LabelCard>
  )
}
