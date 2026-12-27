import { useLayoutEffect, useRef, useState } from 'react'
import lowerFirst from 'lodash/lowerFirst.js'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { inspectNode } from '../canvas/canvas-state'
import { BeginId, Operator } from '../constant'
import { OperatorTile } from '../operator-icon'
import { getOperatorDefinition } from '../operators'
import type { GraphIssue } from '../validation/graph-checks'

/** What the checks found, one row each. A row opens the node it is about. */
export function GraphIssueList({
  issues,
  short,
  onOpen,
}: {
  issues: GraphIssue[]
  /** About how many to show before the rest is asked for. */
  short: number
  onOpen?: () => void
}) {
  const { t, i18n } = useTranslation()
  const [opened, setOpened] = useState(false)
  // A button in place of a single row would save no room.
  const all = opened || issues.length <= short + 1
  const list = useRef<HTMLUListElement>(null)
  // The button that was pressed is gone: go on at the first row it showed.
  useLayoutEffect(() => {
    if (opened) list.current?.children[short]?.querySelector('button')?.focus()
  }, [opened, short])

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
    <>
      <ul ref={list} className="divide-y divide-line">
        {(all ? issues : issues.slice(0, short)).map((issue, index) => (
          <li key={`${index}/${issue.kind}/${issue.nodeId}`}>
            <button
              type="button"
              className="flex w-full items-center gap-space-sm px-space-base py-space-sm text-start focus-ring-inset transition-colors hover:bg-fill-hover"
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
            onClick={() => setOpened(true)}
          >
            {t('agent.delivery.checks.showAll', { total: issues.length })}
          </Button>
        </div>
      )}
    </>
  )
}
