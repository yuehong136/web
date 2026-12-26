import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'

/** Everything the server sent, under its own names, for whoever checks it. */
export function RawData({
  properties,
}: {
  properties: Record<string, unknown>
}) {
  const { t } = useTranslation()
  const entries = Object.entries(properties).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  )
  if (!entries.length) return null
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex items-center gap-space-xs rounded-radius-sm text-sm text-fg-subtle focus-ring hover:text-fg">
        <ChevronRight
          aria-hidden="true"
          className="size-icon-xs transition-transform duration-(--motion-panel) ease-(--ease-out) group-data-panel-open:rotate-90"
        />
        {t('knowledge.graph.panel.raw')}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl className="flex flex-col gap-space-sm pt-space-sm font-mono text-xs">
          {entries.map(([key, value]) => (
            <div key={key}>
              <dt className="text-fg-subtle">{key}</dt>
              <dd className="break-all whitespace-pre-wrap text-fg-muted">
                {typeof value === 'object'
                  ? JSON.stringify(value, null, 1)
                  : String(value)}
              </dd>
            </div>
          ))}
        </dl>
      </CollapsibleContent>
    </Collapsible>
  )
}
