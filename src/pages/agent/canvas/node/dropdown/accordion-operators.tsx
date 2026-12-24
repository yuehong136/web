import { fixedChunkers } from '../../../constant/fixed-chunkers'
import { agentAPI } from '@/api/agent'
import { Button } from '@/components/ui/button'
import { useQuery } from '@tanstack/react-query'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Operator } from '@/pages/agent/constant'
import useGraphStore from '@/pages/agent/store'
import { type PropsWithChildren, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { OperatorItemList } from './operator-item-list'

function OperatorAccordionTrigger({ children }: PropsWithChildren) {
  return (
    <AccordionTrigger className="items-center text-xs text-fg-muted hover:no-underline">
      <span className="h-4 translate-y-1"> {children}</span>
    </AccordionTrigger>
  )
}

export function AccordionOperators({
  isCustomDropdown = false,
  mousePosition,
  nodeId,
}: {
  isCustomDropdown?: boolean
  mousePosition?: { x: number; y: number }
  nodeId?: string
}) {
  const { t } = useTranslation()
  const getOperatorTypeFromId = useGraphStore(
    (state) => state.getOperatorTypeFromId,
  )
  const getParentIdById = useGraphStore((state) => state.getParentIdById)

  const exitLoopList = useMemo(() => {
    if (getOperatorTypeFromId(getParentIdById(nodeId)) === Operator.Loop) {
      return [Operator.ExitLoop]
    }
    return []
  }, [getOperatorTypeFromId, getParentIdById, nodeId])

  return (
    <Accordion
      type="multiple"
      className="max-h-[45vh] overflow-auto px-space-sm text-fg"
      defaultValue={['item-1', 'item-2', 'item-3', 'item-4', 'item-5']}
    >
      <AccordionItem value="item-1">
        <OperatorAccordionTrigger>
          {t('flow.foundation', '基础')}
        </OperatorAccordionTrigger>
        <AccordionContent className="flex flex-col gap-space-base text-fg">
          <OperatorItemList
            operators={[Operator.Agent, Operator.Retrieval]}
            isCustomDropdown={isCustomDropdown}
            mousePosition={mousePosition}
          />
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="item-2">
        <OperatorAccordionTrigger>
          {t('flow.dialog', '对话')}
        </OperatorAccordionTrigger>
        <AccordionContent className="flex flex-col gap-space-base text-fg">
          <OperatorItemList
            operators={[Operator.Message, Operator.A2UI, Operator.UserFillUp]}
            isCustomDropdown={isCustomDropdown}
            mousePosition={mousePosition}
          />
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="item-3">
        <OperatorAccordionTrigger>
          {t('flow.flow', '流程控制')}
        </OperatorAccordionTrigger>
        <AccordionContent className="flex flex-col gap-space-base text-fg">
          <OperatorItemList
            operators={[
              Operator.Switch,
              Operator.Iteration,
              Operator.Loop,
              ...exitLoopList,
              Operator.Categorize,
            ]}
            isCustomDropdown={isCustomDropdown}
            mousePosition={mousePosition}
          />
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="item-4">
        <OperatorAccordionTrigger>
          {t('flow.dataManipulation', '数据操作')}
        </OperatorAccordionTrigger>
        <AccordionContent className="flex flex-col gap-space-base text-fg">
          <OperatorItemList
            operators={[
              Operator.Code,
              Operator.StringTransform,
              Operator.DataOperations,
              Operator.VariableAssigner,
              Operator.ListOperations,
              Operator.VariableAggregator,
            ]}
            isCustomDropdown={isCustomDropdown}
            mousePosition={mousePosition}
          />
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="item-5">
        <OperatorAccordionTrigger>
          {t('flow.tools', '工具')}
        </OperatorAccordionTrigger>
        <AccordionContent className="flex flex-col gap-space-base text-fg">
          <OperatorItemList
            operators={[
              Operator.KeenableSearch,
              Operator.TavilySearch,
              Operator.TavilyExtract,
              Operator.ExeSQL,
              Operator.Google,
              Operator.YahooFinance,
              Operator.Email,
              Operator.DuckDuckGo,
              Operator.Wikipedia,
              Operator.GoogleScholar,
              Operator.ArXiv,
              Operator.PubMed,
              Operator.BGPT,
              Operator.DeepL,
              Operator.GitHub,
              Operator.Invoke,
              Operator.QWeather,
              Operator.SearXNG,
              Operator.DocGenerator,
              Operator.Browser,
              Operator.HTMLReport,
            ]}
            isCustomDropdown={isCustomDropdown}
            mousePosition={mousePosition}
          />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

// 限制画布上某种操作符类型的数量只能为一个
function useRestrictSingleOperatorOnCanvas() {
  const findNodeByName = useGraphStore((state) => state.findNodeByName)

  const restrictSingleOperatorOnCanvas = useCallback(
    (singleOperators: Operator[]) => {
      const list: Operator[] = []
      singleOperators.forEach((operator) => {
        if (!findNodeByName(operator)) {
          list.push(operator)
        }
      })
      return list
    },
    [findNodeByName],
  )

  return restrictSingleOperatorOnCanvas
}

export function PipelineAccordionOperators({
  isCustomDropdown = false,
  mousePosition,
  nodeId,
}: {
  isCustomDropdown?: boolean
  mousePosition?: { x: number; y: number }
  nodeId?: string
}) {
  const restrictSingleOperatorOnCanvas = useRestrictSingleOperatorOnCanvas()
  const getOperatorTypeFromId = useGraphStore(
    (state) => state.getOperatorTypeFromId,
  )
  const { t } = useTranslation()

  const catalogue = useQuery({
    queryKey: ['components', 'ingestion'],
    queryFn: ({ signal }) => agentAPI.listIngestionComponents(signal),
    staleTime: 60_000,
    retry: false,
  })

  if (catalogue.isPending) {
    return (
      <output className="block p-space-sm text-sm">
        {t('common.loading')}
      </output>
    )
  }
  if (catalogue.isError) {
    return (
      <div className="flex items-center justify-between gap-space-xs p-space-sm text-sm">
        <p role="alert">{t('common.operationFailed')}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void catalogue.refetch()}
        >
          {t('common.retry')}
        </Button>
      </div>
    )
  }

  // The catalogue can contain components without an editor, or File,
  // the fixed entry point. Restrict adding nodes, never reading saved DSL.
  // Go publishes lowercase registry keys, Python publishes DSL names.
  const supported = new Set(
    catalogue.data
      .filter((item) => item.category === 'ingestion')
      .map((item) => item.name.toLowerCase()),
  )
  const available = (operator: Operator) =>
    supported.has(operator.toLowerCase())
  const operators = [
    ...restrictSingleOperatorOnCanvas([Operator.Parser, Operator.Tokenizer]),
    Operator.Compiler,
    Operator.Extractor,
  ].filter(available)
  const chunkerOperators = restrictSingleOperatorOnCanvas([
    Operator.TokenChunker,
    Operator.TitleChunker,
    ...fixedChunkers,
  ]).filter(available)
  const showChunker =
    getOperatorTypeFromId(nodeId) !== Operator.Extractor &&
    getOperatorTypeFromId(nodeId) !== Operator.Compiler &&
    chunkerOperators.length > 0

  if (!operators.length && !showChunker) {
    return (
      <p className="p-space-sm text-sm text-fg-muted">{t('common.noData')}</p>
    )
  }

  return (
    <>
      <OperatorItemList
        operators={operators}
        isCustomDropdown={isCustomDropdown}
        mousePosition={mousePosition}
      />
      {showChunker && (
        <Accordion
          type="single"
          collapsible
          className="w-full px-space-base"
          defaultValue="item-1"
        >
          <AccordionItem value="item-1">
            <AccordionTrigger className="translate-y-2 font-normal text-fg hover:no-underline">
              {t('flow.chunker', 'Chunker')}
            </AccordionTrigger>
            <AccordionContent className="flex flex-col gap-space-base">
              <OperatorItemList
                operators={chunkerOperators}
                isCustomDropdown={isCustomDropdown}
                mousePosition={mousePosition}
              />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </>
  )
}
