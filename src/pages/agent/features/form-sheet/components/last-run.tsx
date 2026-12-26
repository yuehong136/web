import { ChevronRight } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { useScrollableRegion } from '@/hooks/use-scrollable-region'
import { cn } from '@/lib/utils'
import { useLastRun } from '../../../canvas/last-run'
import {
  formatElapsedTime,
  RuntimeStatusBadge,
  stringifyValue,
} from '../../runtime-workbench/components/runtime-thought-chain-parts'
import { buildRuntimeThoughtChainNodes } from '../../runtime-workbench/thought-chain-utils'

/** A model's answer can be long; the form below should stay in reach. */
const PREVIEW_LENGTH = 600

/** What the node was given or returned, without the run's own bookkeeping. */
function ownFields(reported: unknown): unknown {
  // Values that changed while it ran are listed; the last ones count.
  const value = Array.isArray(reported) ? reported.at(-1) : reported
  if (!value || typeof value !== 'object') return value
  const own = Object.entries(value).filter(([key]) => !key.startsWith('_'))
  return own.length ? Object.fromEntries(own) : undefined
}

function RunValue({
  label,
  value,
  empty,
  tone,
}: {
  label: string
  value: unknown
  empty?: string
  tone?: 'error'
}) {
  const { t, i18n } = useTranslation()
  const [whole, setWhole] = useState(false)
  const text = useMemo(() => stringifyValue(value), [value])
  const labelId = useId()
  const region = useScrollableRegion<HTMLPreElement>(label, `${whole}${text}`)
  if (!text && !empty) return null
  const long = text.length > PREVIEW_LENGTH

  return (
    <section aria-labelledby={labelId} className="space-y-space-xs text-xs">
      <h4 id={labelId} className="font-medium text-fg-muted">
        {label}
      </h4>
      {text ? (
        <pre
          {...region}
          className={cn(
            'max-h-80 overflow-auto rounded-radius-md p-space-sm font-mono leading-5 [overflow-wrap:anywhere] whitespace-pre-wrap focus-ring',
            tone === 'error'
              ? 'bg-danger-soft text-danger-fg'
              : 'bg-sunken text-fg',
          )}
        >
          {long && !whole ? `${text.slice(0, PREVIEW_LENGTH)}…` : text}
        </pre>
      ) : (
        <p className="text-fg-subtle">{empty}</p>
      )}
      {long && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={whole}
          onClick={() => setWhole(!whole)}
        >
          {whole
            ? t('agent.runtimePanel.lastRun.showLess')
            : t('agent.runtimePanel.lastRun.showAll', {
                size: text.length.toLocaleString(i18n.language),
              })}
        </Button>
      )}
    </section>
  )
}

/**
 * What this node did in the last run from the open canvas. Reads the events
 * of its own node only: the form around it must not render with every event.
 */
export function LastRun({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation()
  const events = useLastRun((run) => run.events[nodeId])
  const running = useLastRun((run) => run.running)
  const [choice, setChoice] = useState<boolean>()
  const rounds = useMemo(
    () => buildRuntimeThoughtChainNodes(events, running),
    [events, running],
  )
  const last = rounds.at(-1)
  if (!last) return null
  const elapsed = formatElapsedTime(last.elapsedTime)

  return (
    <Collapsible
      // A failure is what one comes here to read.
      open={choice ?? last.status === 'error'}
      onOpenChange={setChoice}
      className="border-b border-line-subtle"
      data-last-run={last.status}
    >
      <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-space-sm px-space-md py-space-sm text-sm focus-ring-inset transition-colors hover:bg-fill-hover">
        <ChevronRight
          aria-hidden
          className="size-icon-sm shrink-0 text-fg-subtle transition-transform duration-(--motion-panel) ease-(--ease-out) group-data-panel-open:rotate-90"
        />
        <span className="font-medium text-fg">
          {t('agent.runtimePanel.lastRun.title')}
        </span>
        <RuntimeStatusBadge status={last.status} />
        {elapsed && (
          <span className="ml-auto text-xs text-fg-subtle tabular-nums">
            {elapsed}
          </span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-space-base px-space-md pt-space-xs pb-space-base">
        {rounds.length > 1 && (
          <p className="text-xs text-fg-muted">
            {t('agent.runtimePanel.lastRun.rounds', { count: rounds.length })}
          </p>
        )}
        <RunValue
          label={t('agent.runtimePanel.thoughtChain.error')}
          value={last.error}
          tone="error"
        />
        <RunValue
          label={t('agent.runtime.input')}
          value={ownFields(last.inputs)}
          empty={t('agent.runtimePanel.lastRun.noInput')}
        />
        <RunValue
          label={t('agent.runtime.output')}
          value={ownFields(last.outputs)}
          empty={
            last.status === 'loading'
              ? t('agent.runtimePanel.lastRun.notYet')
              : t('agent.runtimePanel.lastRun.noOutput')
          }
        />
      </CollapsibleContent>
    </Collapsible>
  )
}
