import { useId, useState } from 'react'
import lowerFirst from 'lodash/lowerFirst.js'
import { ChevronRight, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { inspectNode } from '../canvas/canvas-state'
import { BeginId, Operator } from '../constant'
import { OperatorTile } from '../operator-icon'
import { getOperatorDefinition } from '../operators'
import type { GraphIssue } from '../validation/graph-checks'

/** More rows would push the publish button out of the dialog. */
const SHORT_LIST = 3

const focusRow = (row: HTMLElement | null) => row?.focus()

/** What the checks found in the draft. A row opens the node it is about. */
export function GraphIssues({
  issues,
  onOpen,
}: {
  issues: GraphIssue[]
  onOpen?: () => void
}) {
  const { t, i18n } = useTranslation()
  const title = useId()
  const [all, setAll] = useState(issues.length <= SHORT_LIST)

  const operatorName = (id: string) => {
    const operator = id === BeginId ? Operator.Begin : id.split(':')[0]
    const definition = getOperatorDefinition(operator)
    return t(definition?.nameKey ?? `flow.${lowerFirst(operator)}`, operator)
  }
  const describe = ({ kind, operator, missing = [] }: GraphIssue) => {
    const names = kind === 'deletedNode' ? missing.map(operatorName) : missing
    const inTool = kind === 'noDataset' && operator === Operator.Agent
    return t(`agent.delivery.checks.${inTool ? 'noDatasetTool' : kind}`, {
      missing: new Intl.ListFormat(i18n.language).format(names),
    })
  }

  return (
    <section
      aria-labelledby={title}
      className="rounded-radius-lg border border-line bg-surface"
    >
      <div className="flex gap-space-sm p-space-base">
        <TriangleAlert
          aria-hidden
          className="mt-0.5 size-icon-sm shrink-0 text-warning-fg"
        />
        <div className="space-y-space-2xs">
          <h4 id={title} className="text-sm font-medium">
            {t('agent.delivery.checks.title')}
          </h4>
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('agent.delivery.checks.hint')}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {(all ? issues : issues.slice(0, SHORT_LIST)).map((issue, index) => (
          <li key={`${index}/${issue.kind}/${issue.nodeId}`}>
            <button
              type="button"
              ref={all && index === SHORT_LIST ? focusRow : undefined}
              className="flex w-full items-center gap-space-sm px-space-base py-space-sm text-start transition-colors hover:bg-fill-hover"
              onClick={() => {
                onOpen?.()
                inspectNode(issue.nodeId, issue.toolId)
              }}
            >
              <OperatorTile name={issue.operator} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{issue.name}</span>
                <span className="block text-xs leading-relaxed wrap-anywhere text-fg-muted">
                  {describe(issue)}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                className="size-icon-sm shrink-0 text-fg-subtle"
              />
            </button>
          </li>
        ))}
      </ul>
      {!all && (
        <div className="border-t border-line p-space-xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => setAll(true)}
          >
            {t('agent.delivery.checks.showAll', { total: issues.length })}
          </Button>
        </div>
      )}
    </section>
  )
}
