import { forFixedChunkers, fixedChunkerForm } from '../constant/fixed-chunkers'
import { initialCompilerValues } from '../constant/compiler'
import { initialKeenableValues } from '../constant/keenable'
import { initialQueritValues } from '../constant/querit'
import { initialDeepLValues } from '../constant/deepl'
import {
  initialBGPTValues,
  initialImageGenerationValues,
} from '../constant/tool-values'
import { initialPipelineChunker } from '../form/pipeline-chunker/defaults'
import { initialBrowserValues } from '../form/browser-use/constants'
import isEmpty from 'lodash/isEmpty'
import merge from 'lodash/merge'
import { prepareListOperationsForm } from '../form/list-operations/utils'
import type { AgentOperator } from '@/types/agent'
import { normalizeMessageFormForStore } from '../utils/message-content'
import {
  normalizeOperatorFormForDsl,
  normalizeOperatorFormForStore,
} from './normalizers'
import {
  AgentGlobals,
  Operator,
  initialA2UIValues,
  initialAgentValues,
  initialArXivValues,
  initialBeginValues,
  initialBingValues,
  initialCategorizeValues,
  initialCodeValues,
  initialCrawlerValues,
  initialDataOperationsValues,
  initialDuckValues,
  initialEmailValues,
  initialExcelProcessorValues,
  initialExtractorValues,
  initialExeSqlValues,
  initialFileValues,
  initialGithubValues,
  initialGoogleScholarValues,
  initialGoogleValues,
  initialIterationStartValues,
  initialIterationValues,
  initialInvokeValues,
  initialKeywordExtractValues,
  initialListOperationsValues,
  initialLoopValues,
  initialMessageValues,
  initialNoteValues,
  initialParserValues,
  initialDocGeneratorValues,
  initialPlaceholderValues,
  initialPubMedValues,
  initialRelevantValues,
  initialRetrievalValues,
  initialRewriteQuestionValues,
  initialSearXNGValues,
  initialStringTransformValues,
  initialSwitchValues,
  initialTavilyExtractValues,
  initialTavilyValues,
  initialTokenizerValues,
  initialUserFillUpValues,
  initialVariableAggregatorValues,
  initialVariableAssignerValues,
  initialWaitingDialogueValues,
  initialQWeatherValues,
  initialWenCaiValues,
  initialWikipediaValues,
  initialYahooFinanceValues,
  type Operator as OperatorType,
} from '../constant'
import {
  initialTitleChunkerValues,
  initialTokenChunkerValues,
} from '../form/chunker-constants'
import { initialHTMLReportValues } from '../form/html-report/constants'

const operatorDefaultValues: Record<OperatorType, Record<string, unknown>> = {
  [Operator.Begin]: initialBeginValues,
  [Operator.Retrieval]: initialRetrievalValues,
  [Operator.Message]: initialMessageValues,
  [Operator.A2UI]: initialA2UIValues,
  [Operator.Categorize]: initialCategorizeValues,
  [Operator.Switch]: initialSwitchValues,
  [Operator.Relevant]: initialRelevantValues,
  [Operator.RewriteQuestion]: initialRewriteQuestionValues,
  [Operator.KeywordExtract]: initialKeywordExtractValues,
  [Operator.Agent]: initialAgentValues,
  [Operator.Tool]: {},
  [Operator.WaitingDialogue]: initialWaitingDialogueValues,
  [Operator.Note]: initialNoteValues,
  [Operator.Placeholder]: initialPlaceholderValues,
  [Operator.Iteration]: initialIterationValues,
  [Operator.IterationStart]: initialIterationStartValues,
  [Operator.Code]: initialCodeValues,
  [Operator.DuckDuckGo]: initialDuckValues,
  [Operator.Wikipedia]: initialWikipediaValues,
  [Operator.PubMed]: initialPubMedValues,
  [Operator.BGPT]: initialBGPTValues,
  [Operator.DeepL]: initialDeepLValues,
  [Operator.ArXiv]: initialArXivValues,
  [Operator.Google]: initialGoogleValues,
  [Operator.Bing]: initialBingValues,
  [Operator.GoogleScholar]: initialGoogleScholarValues,
  [Operator.GitHub]: initialGithubValues,
  [Operator.SearXNG]: initialSearXNGValues,
  [Operator.KeenableSearch]: initialKeenableValues,
  [Operator.QueritSearch]: initialQueritValues,
  [Operator.TavilySearch]: initialTavilyValues,
  [Operator.TavilyExtract]: initialTavilyExtractValues,
  [Operator.ImageGeneration]: initialImageGenerationValues,
  [Operator.AkShare]: { top_n: 10 },
  [Operator.QWeather]: initialQWeatherValues,
  [Operator.WenCai]: initialWenCaiValues,
  [Operator.YahooFinance]: initialYahooFinanceValues,
  [Operator.ExeSQL]: initialExeSqlValues,
  [Operator.Crawler]: initialCrawlerValues,
  [Operator.Invoke]: initialInvokeValues,
  [Operator.Email]: initialEmailValues,
  [Operator.UserFillUp]: initialUserFillUpValues,
  [Operator.StringTransform]: initialStringTransformValues,
  [Operator.DocGenerator]: initialDocGeneratorValues,
  [Operator.PipelineChunker]: initialPipelineChunker,
  [Operator.Browser]: initialBrowserValues,
  [Operator.HTMLReport]: initialHTMLReportValues,
  [Operator.ExcelProcessor]: initialExcelProcessorValues,
  [Operator.DataOperations]: initialDataOperationsValues,
  [Operator.ListOperations]: initialListOperationsValues,
  [Operator.VariableAssigner]: initialVariableAssignerValues,
  [Operator.VariableAggregator]: initialVariableAggregatorValues,
  [Operator.Loop]: initialLoopValues,
  [Operator.LoopStart]: initialLoopValues,
  [Operator.ExitLoop]: {},
  [Operator.File]: initialFileValues,
  [Operator.Parser]: initialParserValues,
  [Operator.Tokenizer]: initialTokenizerValues,
  [Operator.TokenChunker]: initialTokenChunkerValues,
  [Operator.TitleChunker]: initialTitleChunkerValues,
  ...forFixedChunkers(fixedChunkerForm),
  [Operator.Extractor]: initialExtractorValues,
  [Operator.Compiler]: initialCompilerValues,
}

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value)
  }

  return JSON.parse(JSON.stringify(value)) as T
}

export function getOperatorDefaultForm(
  operator: OperatorType,
): Record<string, unknown> {
  return cloneValue(operatorDefaultValues[operator] || {})
}

export function mergeOperatorFormWithDefaults(
  operator: OperatorType,
  form?: Record<string, unknown>,
): Record<string, unknown> {
  if (operator === Operator.Parser) {
    // Merging the initial array by index would re-add removed families.
    return normalizeOperatorFormForStore(operator, form)
  }
  if (
    operator === Operator.Extractor &&
    form &&
    (!('field_name' in form) || form.field_name === '') &&
    ('auto_keywords' in form ||
      'auto_questions' in form ||
      'auto_tags' in form ||
      'tag_file_id' in form)
  ) {
    return normalizeOperatorFormForStore(operator, form)
  }
  if (operator === Operator.TitleChunker) {
    // Its normalizer owns defaults and legacy levels/rules/hierarchy migration.
    return normalizeOperatorFormForStore(operator, form)
  }

  const nextForm =
    operator === Operator.ListOperations
      ? prepareListOperationsForm(form)
      : operator === Operator.Message
        ? normalizeMessageFormForStore(form)
        : form || {}
  const mergedForm = merge({}, getOperatorDefaultForm(operator), nextForm)

  if (
    operator === Operator.Tokenizer &&
    Array.isArray(nextForm.search_method)
  ) {
    // Search methods are a selection. An indexed merge appends disabled defaults.
    const methods: unknown[] = nextForm.search_method
    mergedForm.search_method = methods.slice()
  }

  if (operator === Operator.PipelineChunker && 'inputs' in nextForm) {
    mergedForm.inputs = nextForm.inputs
  }

  if (operator === Operator.TokenChunker) {
    ;(['delimiters', 'children_delimiters'] as const).forEach((key) => {
      if (key in nextForm) {
        mergedForm[key] = nextForm[key]
      }
    })
  }

  if (operator === Operator.Code) {
    // The keys in these are names the user gave, as in the form of the node.
    ;(['arguments', 'outputs'] as const).forEach((key) => {
      if (!isEmpty(nextForm[key])) mergedForm[key] = nextForm[key]
    })
  }

  return normalizeOperatorFormForStore(operator, mergedForm)
}

export function buildDslOperatorParams(
  operator: OperatorType,
  form?: Record<string, unknown>,
): AgentOperator['obj']['params'] {
  return normalizeOperatorFormForDsl(
    operator,
    mergeOperatorFormWithDefaults(operator, form),
  )
}

export const operatorDefaultsMap = operatorDefaultValues

export function buildDefaultDslGlobals(): Record<string, unknown> {
  return {
    [AgentGlobals.SysQuery]: '',
    [AgentGlobals.SysUserId]: '',
    [AgentGlobals.SysConversationTurns]: 0,
    [AgentGlobals.SysFiles]: [],
    [AgentGlobals.SysFileRefs]: [],
    [AgentGlobals.SysHistory]: [],
    [AgentGlobals.SysDate]: '',
  }
}
