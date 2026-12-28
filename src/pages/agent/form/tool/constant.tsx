import type { ComponentType } from 'react'
import { Operator } from '../../constant'
import type { INextOperatorForm } from '../../types'
import { AkShareToolForm } from './akshare-tool-form'
import ArxivToolForm from './arxiv-form'
import BingToolForm from './bing-form'
import CrawlerToolForm from './crawler-form'
import DuckDuckGoToolForm from './duckduckgo-form'
import EmailToolForm from './email-form'
import ExeSQLToolForm from './exesql-form'
import GithubToolForm from './github-form'
import GoogleToolForm from './google-form'
import GoogleScholarToolForm from './google-scholar-form'
import ImageGenerationToolForm from './image-generation-form'
import { KeenableToolForm } from '../keenable'
import { QueritToolForm } from '../querit'
import PubMedToolForm from './pubmed-form'
import { BGPTToolForm } from '../bgpt'
import { DeepLToolForm } from '../deepl'
import RetrievalToolForm from './retrieval-form'
import SearXNGToolForm from './searxng-form'
import TavilyToolForm, { TavilyExtractToolForm } from './tavily-form'
import { QWeatherToolForm } from '../qweather'
import WenCaiToolForm from './wencai-form'
import WikipediaToolForm from './wikipedia-form'
import YahooFinanceToolForm from './yahoo-finance-form'

function EmptyToolConfig() {
  return null
}

export const ToolFormConfigMap: Partial<
  Record<Operator, ComponentType<INextOperatorForm>>
> = {
  [Operator.AkShare]: AkShareToolForm,
  [Operator.ArXiv]: ArxivToolForm,
  [Operator.Bing]: BingToolForm,
  [Operator.Code]: EmptyToolConfig,
  [Operator.Crawler]: CrawlerToolForm,
  [Operator.DuckDuckGo]: DuckDuckGoToolForm,
  [Operator.Email]: EmailToolForm,
  [Operator.ExeSQL]: ExeSQLToolForm,
  [Operator.GitHub]: GithubToolForm,
  [Operator.Google]: GoogleToolForm,
  [Operator.GoogleScholar]: GoogleScholarToolForm,
  [Operator.ImageGeneration]: ImageGenerationToolForm,
  [Operator.PubMed]: PubMedToolForm,
  [Operator.BGPT]: BGPTToolForm,
  [Operator.DeepL]: DeepLToolForm,
  [Operator.Retrieval]: RetrievalToolForm,
  [Operator.SearXNG]: SearXNGToolForm,
  [Operator.KeenableSearch]: KeenableToolForm,
  [Operator.QueritSearch]: QueritToolForm,
  [Operator.TavilySearch]: TavilyToolForm,
  [Operator.TavilyExtract]: TavilyExtractToolForm,
  [Operator.QWeather]: QWeatherToolForm,
  [Operator.WenCai]: WenCaiToolForm,
  [Operator.Wikipedia]: WikipediaToolForm,
  [Operator.YahooFinance]: YahooFinanceToolForm,
}
