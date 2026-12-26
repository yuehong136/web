import { useQuery } from '@tanstack/react-query'
import type { Edge, ReactFlowInstance } from '@xyflow/react'
import lowerFirst from 'lodash/lowerFirst.js'
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { agentAPI } from '@/api/agent'
import { Button } from '@/components/ui/button'
import { Command } from '@/components/ui/command'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { PREVENT_CLOSE_DELAY, type Operator } from '../../constant'
import type { AgentInstanceContextType } from '../../context'
import { useIsPipeline } from '../../hooks/use-is-pipeline'
import { OperatorTile } from '../../operator-icon'
import { OPERATOR_KEYWORDS } from '@/locales/operator-keywords'
import { getOperatorDefinition } from '../../operators/registry'
import type { RAGFlowNodeType } from '../../types'
import {
  closeNodePicker,
  focusEdge,
  nodeElement,
  setPickerQuery,
  useCanvasState,
  type PickerRequest,
  type PickerTarget,
} from '../canvas-state'
import { addPickedNode } from './add-node'
import { describePlace } from './place'
import { reveal } from '../viewport'
import { recentOperators } from './recent'
import { searchOperators, type PickerOperator } from './search'

interface Entry extends PickerOperator {
  value: string
  disabled: boolean
}

export interface NodePickerPanelProps {
  flow?: ReactFlowInstance<RAGFlowNodeType, Edge>
  addCanvasNode: AgentInstanceContextType['addCanvasNode']
  /** Runs before the picker closes, to swap the stand-in for the new node. */
  onNodeCreated: (nodeId: string) => void
}

const PLACEMENT = {
  handle: { side: 'right', align: 'start', sideOffset: 12 },
  drop: { side: 'right', align: 'start', sideOffset: 12 },
  edge: { side: 'bottom', align: 'center', sideOffset: 8 },
  canvas: { side: 'bottom', align: 'start', sideOffset: 8 },
} as const satisfies Record<PickerTarget['kind'], object>

function OperatorList({
  target,
  flow,
  onPick,
}: {
  target: PickerTarget
  flow: NonNullable<NodePickerPanelProps['flow']>
  onPick: (operator: Operator) => void
}) {
  const { t } = useTranslation()
  const isPipeline = useIsPipeline()
  const query = useCanvasState((state) => state.pickerQuery)
  const [highlighted, setHighlighted] = useState<string>()
  // Kept as it was on opening: picking must not reorder the list on its way out.
  const [recent] = useState(() => recentOperators.get())
  const [place] = useState(() =>
    describePlace(target, flow.screenToFlowPosition),
  )
  const catalogue = useQuery({
    queryKey: ['components', 'ingestion'],
    queryFn: ({ signal }) => agentAPI.listIngestionComponents(signal),
    enabled: isPipeline,
    staleTime: 60_000,
    retry: false,
  })

  const groups = useMemo(() => {
    const describe = (operator: Operator, group?: string): Entry => {
      const definition = getOperatorDefinition(operator)
      const defaultName = definition?.defaultName ?? operator
      const name = t(
        definition?.nameKey ?? `flow.${lowerFirst(operator)}`,
        defaultName,
      )
      const problem = place.problem(operator, name)
      return {
        value: group ? `${group}/${operator}` : operator,
        operator,
        name,
        defaultName,
        description: t(
          definition?.descriptionKey ??
            `flow.${lowerFirst(operator)}Description`,
          definition?.description ?? '',
        ),
        keywords: OPERATOR_KEYWORDS[operator],
        blocked: problem && t(problem.key, problem.values),
        disabled: !!problem,
      }
    }
    const available = isPipeline
      ? place.pipelineGroups(
          (catalogue.data ?? []).flatMap((item) =>
            item.category === 'ingestion' ? [item.name] : [],
          ),
        )
      : place.groups()
    const found = searchOperators(
      available.map(({ id, headingKey, operators }) => ({
        id,
        heading: headingKey && t(headingKey),
        items: operators.map((operator) => describe(operator)),
      })),
      query,
    )
    if (query.trim()) return found
    const offered = new Set(available.flatMap(({ operators }) => operators))
    const last = recent
      .filter((operator) => offered.has(operator))
      .map((operator) => describe(operator, 'recent'))
      .filter((item) => !item.disabled)
    return last.length
      ? [
          {
            id: 'recent',
            heading: t('agent.canvas.picker.recent'),
            items: last,
          },
          ...found,
        ]
      : found
  }, [catalogue.data, isPipeline, place, query, recent, t])

  const entries = groups.flatMap(({ items }) => items)
  const current =
    entries.find(({ value }) => value === highlighted) ?? entries[0]

  let empty: ReactNode = query.trim()
    ? t('agent.canvas.picker.noMatch', { query: query.trim() })
    : t('agent.canvas.picker.nothingLeft')
  if (isPipeline && catalogue.isPending) empty = t('common.loading')
  if (isPipeline && catalogue.isError)
    empty = (
      <div className="flex flex-col items-center gap-space-sm">
        <p role="alert">{t('agent.canvas.picker.loadFailed')}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={(event) => {
            // The button goes away; the search field is where to go on.
            event.currentTarget
              .closest('[role="dialog"]')
              ?.querySelector('input')
              ?.focus()
            void catalogue.refetch()
          }}
        >
          {t('common.retry')}
        </Button>
      </div>
    )

  return (
    <Command
      // One height for every query, so the field under the cursor stays put.
      className="h-96"
      listClassName="max-h-none flex-1 scroll-py-space-xs data-empty:flex-none"
      groups={groups}
      input={{ placeholder: t('agent.canvas.picker.search') }}
      searchValue={query}
      onSearchChange={setPickerQuery}
      onHighlight={(item) => setHighlighted(item?.value)}
      onSelect={(item) => onPick(item.operator)}
      empty={empty}
      footer={
        <p
          aria-live="polite"
          className={cn(
            'mt-auto shrink-0 border-t border-line-subtle px-space-md py-space-sm text-xs',
            current?.blocked ? 'text-warning-fg' : 'text-fg-muted',
          )}
        >
          <span className="line-clamp-2 min-h-[2lh]">
            {current?.blocked ?? current?.description}
          </span>
        </p>
      }
    >
      {({ operator, name }) => (
        <>
          <OperatorTile name={operator} />
          <span className="truncate">{name}</span>
        </>
      )}
    </Command>
  )
}

/**
 * The one list of operators, for a handle, a dropped connection, the middle of
 * an edge and the empty canvas. It is drawn beside the canvas, not inside a
 * node: events in it must not reach the handle, the node or the flow.
 */
export function NodePickerPanel({
  flow,
  addCanvasNode,
  onNodeCreated,
}: NodePickerPanelProps) {
  const { t } = useTranslation()
  const request = useCanvasState((state) => state.picker)
  // Drawn open the first time, it would appear without its entrance.
  const closedOnce = useDeferredValue(true, false)
  // The last one stays on screen while the picker fades out.
  const [shown, setShown] = useState<PickerRequest | null>(null)
  if (request && request !== shown) setShown(request)
  const created = useRef<string>(undefined)

  useEffect(
    () =>
      useCanvasState.subscribe(({ picker }, { picker: previous }) => {
        if (picker && picker !== previous) created.current = undefined
      }),
    [],
  )

  const pick = (operator: Operator) => {
    if (!flow || !request) return
    const pane =
      document.querySelector('.react-flow')?.getBoundingClientRect() ??
      new DOMRect()
    const centre = flow.screenToFlowPosition({
      x: pane.left + pane.width / 2,
      y: pane.top + pane.height / 2,
    })
    const id = addPickedNode(operator, request.target, addCanvasNode, centre)
    if (id) {
      created.current = id
      recentOperators.remember(operator)
      if (request.target.kind === 'drop') onNodeCreated(id)
      reveal(flow, id, pane)
    } else toast.error(t('agent.canvas.picker.placeGone'))
    closeNodePicker()
  }

  return (
    <Popover
      open={closedOnce && !!request}
      onOpenChange={(open, details) => {
        if (open) return
        // Letting go of a connection ends in a click on the canvas.
        if (
          request?.target.kind === 'drop' &&
          details.reason === 'outside-press' &&
          performance.now() - request.openedAt < PREVENT_CLOSE_DELAY
        )
          return details.cancel()
        closeNodePicker()
      }}
    >
      {shown && flow && (
        <PopoverContent
          aria-label={t('agent.canvas.picker.title')}
          anchor={{ getBoundingClientRect: () => shown.anchor }}
          {...PLACEMENT[shown.target.kind]}
          positionerClassName="z-[1100]"
          // `nokey` keeps Delete and the arrow keys away from the canvas.
          className="nokey flex w-80 flex-col overflow-hidden p-0"
          data-node-picker=""
          finalFocus={(how) => {
            if (created.current) return nodeElement(created.current)
            if (shown.target.kind !== 'edge') return true
            // The button it was opened with is gone; Tab leads back to it.
            if (how === 'keyboard') focusEdge(shown.target.edgeId)
            return false
          }}
        >
          <OperatorList
            key={shown.openedAt}
            target={shown.target}
            flow={flow}
            onPick={pick}
          />
        </PopoverContent>
      )}
    </Popover>
  )
}
