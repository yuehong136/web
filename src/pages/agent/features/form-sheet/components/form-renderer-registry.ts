import { forFixedChunkers } from '../../../constant/fixed-chunkers'
import { BrowserForm } from '../../../form/browser-use'
import { lazy, type ComponentType } from 'react'
import { Operator } from '../../../constant'
import { AgentForm } from '../../../form/agent'
import { A2UIForm } from '../../../form/a2ui'
import { ArxivForm } from '../../../form/arxiv'
import { BeginForm } from '../../../form/begin'
import { BingForm } from '../../../form/bing'
import { CategorizeForm } from '../../../form/categorize'
import { CodeForm } from '../../../form/code-form'
import { CrawlerForm } from '../../../form/crawler'
import { DataOperationsForm } from '../../../form/data-operations'
import { DuckDuckGoForm } from '../../../form/duckduckgo'
import { EmailForm } from '../../../form/email'
import { CompilerForm } from '../../../form/compiler'
import { ExtractorForm } from '../../../form/extractor'
import { ExeSQLForm } from '../../../form/exesql'
import { GithubForm } from '../../../form/github'
import { GoogleForm } from '../../../form/google'
import { GoogleScholarForm } from '../../../form/google-scholar'
import { InvokeForm } from '../../../form/invoke'
import { IterationForm } from '../../../form/iteration'
import { IterationStartForm } from '../../../form/iteration-start'
import { KeywordExtractForm } from '../../../form/keyword-extract-form'
import { ListOperationsForm } from '../../../form/list-operations'
import { LoopForm } from '../../../form/loop'
import { MessageForm } from '../../../form/message'
import { ParserForm } from '../../../form/parser'
import { DocGeneratorForm } from '../../../form/doc-generator'
import { PubMedForm } from '../../../form/pubmed'
import { BGPTForm } from '../../../form/bgpt'
import { DeepLForm } from '../../../form/deepl'
import { RelevantForm } from '../../../form/relevant-form'
import { RetrievalForm } from '../../../form/retrieval'
import { RewriteQuestionForm } from '../../../form/rewrite-question'
import { SearXNGForm } from '../../../form/searxng'
import { FixedChunkerForm } from '../../../form/fixed-chunker'
import { TitleChunkerForm } from '../../../form/title-chunker'
import { PipelineChunkerForm } from '../../../form/pipeline-chunker'
import { TokenChunkerForm } from '../../../form/token-chunker'
import { StringTransformForm } from '../../../form/string-transform'
import { SwitchForm } from '../../../form/switch'
import { TavilyExtractForm } from '../../../form/tavily-extract'
import { KeenableForm } from '../../../form/keenable'
import { QueritForm } from '../../../form/querit'
import { TavilyForm } from '../../../form/tavily'
import { ToolForm } from '../../../form/tool'
import { TokenizerForm } from '../../../form/tokenizer'
import { UserFillUpForm } from '../../../form/user-fill-up'
import { VariableAggregatorForm } from '../../../form/variable-aggregator'
import { VariableAssignerForm } from '../../../form/variable-assigner'
import { QWeatherForm } from '../../../form/qweather'
import { WenCaiForm } from '../../../form/wencai'
import { WikipediaForm } from '../../../form/wikipedia'
import { YahooFinanceForm } from '../../../form/yahoo-finance'
import type { INextOperatorForm } from '../../../types'

const EmptyForm: ComponentType<INextOperatorForm> = () => null

// The HTML report designer is about half of the canvas code and only needed
// when such a node is open, so it loads on demand (FormRenderer suspends).
const HTMLReportForm = lazy(async () => {
  const module = await import('../../../form/html-report')
  return { default: module.HTMLReportForm }
})

export const migratedFormRenderers: Record<
  string,
  ComponentType<INextOperatorForm>
> = {
  [Operator.Begin]: BeginForm,
  [Operator.Retrieval]: RetrievalForm,
  [Operator.Message]: MessageForm,
  [Operator.A2UI]: A2UIForm,
  [Operator.Categorize]: CategorizeForm,
  [Operator.Switch]: SwitchForm,
  [Operator.Agent]: AgentForm,
  [Operator.Tool]: ToolForm,
  [Operator.RewriteQuestion]: RewriteQuestionForm,
  [Operator.Iteration]: IterationForm,
  [Operator.IterationStart]: IterationStartForm,
  [Operator.Loop]: LoopForm,
  [Operator.Invoke]: InvokeForm,
  [Operator.DataOperations]: DataOperationsForm,
  [Operator.ListOperations]: ListOperationsForm,
  [Operator.VariableAggregator]: VariableAggregatorForm,
  [Operator.VariableAssigner]: VariableAssignerForm,
  [Operator.UserFillUp]: UserFillUpForm,
  [Operator.StringTransform]: StringTransformForm,
  [Operator.Parser]: ParserForm,
  [Operator.Tokenizer]: TokenizerForm,
  [Operator.PipelineChunker]: PipelineChunkerForm,
  [Operator.TokenChunker]: TokenChunkerForm,
  [Operator.Extractor]: ExtractorForm,
  [Operator.Compiler]: CompilerForm,
  [Operator.TitleChunker]: TitleChunkerForm,
  ...forFixedChunkers(FixedChunkerForm),
  [Operator.DocGenerator]: DocGeneratorForm,
  [Operator.Browser]: BrowserForm,
  [Operator.HTMLReport]: HTMLReportForm,
  [Operator.ExeSQL]: ExeSQLForm,
  [Operator.Crawler]: CrawlerForm,
  [Operator.DuckDuckGo]: DuckDuckGoForm,
  [Operator.Wikipedia]: WikipediaForm,
  [Operator.PubMed]: PubMedForm,
  [Operator.BGPT]: BGPTForm,
  [Operator.DeepL]: DeepLForm,
  [Operator.ArXiv]: ArxivForm,
  [Operator.Google]: GoogleForm,
  [Operator.Bing]: BingForm,
  [Operator.GoogleScholar]: GoogleScholarForm,
  [Operator.GitHub]: GithubForm,
  [Operator.SearXNG]: SearXNGForm,
  [Operator.KeenableSearch]: KeenableForm,
  [Operator.QueritSearch]: QueritForm,
  [Operator.TavilySearch]: TavilyForm,
  [Operator.TavilyExtract]: TavilyExtractForm,
  [Operator.QWeather]: QWeatherForm,
  [Operator.WenCai]: WenCaiForm,
  [Operator.YahooFinance]: YahooFinanceForm,
  [Operator.Email]: EmailForm,
}

export const legacyFormRenderers: Record<
  string,
  ComponentType<INextOperatorForm>
> = {
  [Operator.Code]: CodeForm,
  [Operator.KeywordExtract]: KeywordExtractForm,
  [Operator.Relevant]: RelevantForm,
  [Operator.ExitLoop]: EmptyForm,
  [Operator.ExcelProcessor]: ToolForm,
  [Operator.WaitingDialogue]: CodeForm,
  [Operator.File]: EmptyForm,
  [Operator.Note]: EmptyForm,
  [Operator.Placeholder]: EmptyForm,
}

export function resolveFormRendererComponent(rendererKey?: string) {
  if (!rendererKey) {
    return null
  }

  return (
    migratedFormRenderers[rendererKey] ||
    legacyFormRenderers[rendererKey] ||
    null
  )
}
