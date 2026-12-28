import { forFixedChunkers, fixedChunkers } from './constant/fixed-chunkers'
import { Operator } from './constant'
import {
  Bot,
  BookOpen,
  CloudSun,
  ChartCandlestick,
  Code,
  Combine,
  DatabaseZap,
  Equal,
  FileChartColumn,
  FileCode,
  FileText,
  FileSearch,
  ImagePlus,
  Filter,
  GitBranch,
  GitFork,
  Globe,
  HousePlus,
  Infinity as InfinityIcon,
  Layers,
  Languages,
  LayoutTemplate,
  LibraryBig,
  ListFilter,
  ListTree,
  LogOut,
  Mail,
  MessageSquareMore,
  MessageSquareText,
  NotebookPen,
  Repeat,
  Repeat2,
  Replace,
  Search,
  Split,
  SquareCode,
  StickyNote,
  TextCursorInput,
  Type,
  Webhook,
  Wrench,
} from 'lucide-react'

/**
 * One Lucide glyph per operator. The RAGFlow icon font used to draw 17 of
 * them first; it is gone, and A2UI and Note, whose symbols it never had,
 * rendered blank.
 */
export const LucideIconMap: Record<string, typeof Bot> = {
  [Operator.Begin]: HousePlus,
  [Operator.Retrieval]: LibraryBig,
  [Operator.Message]: MessageSquareText,
  [Operator.A2UI]: LayoutTemplate,
  [Operator.Categorize]: Split,
  [Operator.Switch]: GitFork,
  [Operator.Relevant]: GitBranch,
  [Operator.RewriteQuestion]: Replace,
  [Operator.KeywordExtract]: Type,
  [Operator.Agent]: Bot,
  [Operator.Tool]: Wrench,
  [Operator.Note]: NotebookPen,
  [Operator.Placeholder]: StickyNote,
  [Operator.Iteration]: Repeat2,
  [Operator.IterationStart]: Repeat,
  [Operator.Code]: SquareCode,
  [Operator.DuckDuckGo]: Search,
  [Operator.Wikipedia]: Globe,
  [Operator.PubMed]: FileText,
  [Operator.BGPT]: FileSearch,
  [Operator.DeepL]: Languages,
  [Operator.ArXiv]: FileText,
  [Operator.Google]: Search,
  [Operator.Bing]: Search,
  [Operator.GoogleScholar]: Search,
  [Operator.GitHub]: Code,
  [Operator.SearXNG]: Search,
  [Operator.KeenableSearch]: Search,
  [Operator.QueritSearch]: Search,
  [Operator.TavilySearch]: Search,
  [Operator.TavilyExtract]: FileText,
  [Operator.ImageGeneration]: ImagePlus,
  [Operator.AkShare]: ChartCandlestick,
  [Operator.QWeather]: CloudSun,
  [Operator.WenCai]: Search,
  [Operator.YahooFinance]: ChartCandlestick,
  [Operator.ExeSQL]: DatabaseZap,
  [Operator.Crawler]: Globe,
  [Operator.Invoke]: Webhook,
  [Operator.Email]: Mail,
  [Operator.UserFillUp]: MessageSquareMore,
  [Operator.StringTransform]: TextCursorInput,
  [Operator.PipelineChunker]: Split,
  [Operator.DocGenerator]: FileText,
  [Operator.Browser]: Globe,
  [Operator.HTMLReport]: FileChartColumn,
  [Operator.DataOperations]: FileCode,
  [Operator.ListOperations]: ListFilter,
  [Operator.VariableAssigner]: Equal,
  [Operator.VariableAggregator]: Combine,
  [Operator.Loop]: InfinityIcon,
  [Operator.LoopStart]: InfinityIcon,
  [Operator.ExitLoop]: LogOut,
  [Operator.File]: FileText,
  [Operator.Parser]: FileCode,
  [Operator.Tokenizer]: Type,
  [Operator.TokenChunker]: ListTree,
  [Operator.TitleChunker]: Layers,
  ...forFixedChunkers(Layers),
  [Operator.Extractor]: Filter,
  [Operator.Compiler]: BookOpen,
}

/**
 * Operator families, matching the groups of the add-node menu. Each family
 * keeps one tile colour wherever an operator is shown (nodes, menus, panels,
 * run timelines).
 */
export type OperatorCategory =
  | 'start'
  | 'ai'
  | 'knowledge'
  | 'dialog'
  | 'flow'
  | 'data'
  | 'tool'
  | 'ingestion'
  | 'note'

const CATEGORY_MEMBERS: Record<
  Exclude<OperatorCategory, 'tool'>,
  readonly string[]
> = {
  start: [Operator.Begin, Operator.IterationStart, Operator.LoopStart],
  ai: [
    Operator.Agent,
    Operator.RewriteQuestion,
    Operator.KeywordExtract,
    Operator.Compiler,
    Operator.Extractor,
  ],
  knowledge: [Operator.Retrieval],
  dialog: [
    Operator.Message,
    Operator.A2UI,
    Operator.UserFillUp,
    Operator.WaitingDialogue,
  ],
  flow: [
    Operator.Categorize,
    Operator.Switch,
    Operator.Relevant,
    Operator.Iteration,
    Operator.Loop,
    Operator.ExitLoop,
  ],
  data: [
    Operator.PipelineChunker,
    Operator.Code,
    Operator.StringTransform,
    Operator.DataOperations,
    Operator.ListOperations,
    Operator.VariableAssigner,
    Operator.VariableAggregator,
  ],
  ingestion: [
    Operator.File,
    Operator.Parser,
    Operator.Tokenizer,
    Operator.TokenChunker,
    Operator.TitleChunker,
    ...fixedChunkers,
  ],
  note: [Operator.Note, Operator.Placeholder],
}

const OPERATOR_CATEGORY = new Map<string, OperatorCategory>(
  Object.entries(CATEGORY_MEMBERS).flatMap(([category, members]) =>
    members.map((member) => [member, category as OperatorCategory] as const),
  ),
)

/** Anything else is a tool (search engines, HTTP, mail, SQL, MCP…). */
export function getOperatorCategory(
  operator?: string | null,
): OperatorCategory {
  return (operator && OPERATOR_CATEGORY.get(operator)) || 'tool'
}

/**
 * Avatar tints per family (tomato, amber, olive, green, teal, blue, violet,
 * pink): Agent and knowledge nodes share the Agent and knowledge-base kind
 * colours. Static strings so Tailwind sees every class.
 */
export const OPERATOR_CATEGORY_TONE: Record<OperatorCategory, string> = {
  start: 'bg-avatar-4-bg text-avatar-4-fg',
  ai: 'bg-avatar-7-bg text-avatar-7-fg',
  knowledge: 'bg-avatar-5-bg text-avatar-5-fg',
  dialog: 'bg-avatar-6-bg text-avatar-6-fg',
  flow: 'bg-avatar-2-bg text-avatar-2-fg',
  data: 'bg-avatar-3-bg text-avatar-3-fg',
  tool: 'bg-avatar-1-bg text-avatar-1-fg',
  ingestion: 'bg-avatar-8-bg text-avatar-8-fg',
  note: 'bg-sunken text-fg-muted',
}
