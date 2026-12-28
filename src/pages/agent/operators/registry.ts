import { NodeMap, Operator } from '../constant'
import { resolveOperatorDescription } from './descriptions'
import {
  AgentOperatorCategory,
  AgentOperatorMode,
  type AgentOperatorDefinition,
  type OperatorRegistry,
} from './types'

type Config = Omit<
  AgentOperatorDefinition,
  'type' | 'nodeType' | 'description' | 'iconKey'
>
function group(category: AgentOperatorCategory, mode: AgentOperatorMode) {
  return (
    defaultName: string,
    options?: Omit<Config, 'category' | 'mode' | 'defaultName'>,
  ): Config => ({ category, mode, defaultName, ...options })
}

const agentCore = group(AgentOperatorCategory.CORE, AgentOperatorMode.AGENT)
const sharedCore = group(AgentOperatorCategory.CORE, AgentOperatorMode.SHARED)
const agentControl = group(
  AgentOperatorCategory.CONTROL,
  AgentOperatorMode.AGENT,
)
const sharedControl = group(
  AgentOperatorCategory.CONTROL,
  AgentOperatorMode.SHARED,
)
const agentNode = group(AgentOperatorCategory.AGENT, AgentOperatorMode.AGENT)
const sharedUtility = group(
  AgentOperatorCategory.UTILITY,
  AgentOperatorMode.SHARED,
)
const agentTool = group(AgentOperatorCategory.TOOL, AgentOperatorMode.AGENT)
const sharedData = group(AgentOperatorCategory.DATA, AgentOperatorMode.SHARED)
const agentData = group(AgentOperatorCategory.DATA, AgentOperatorMode.AGENT)
const sharedContent = group(
  AgentOperatorCategory.CONTENT,
  AgentOperatorMode.SHARED,
)
const pipelineData = group(
  AgentOperatorCategory.DATA,
  AgentOperatorMode.PIPELINE,
)
const pipelineNode = group(
  AgentOperatorCategory.PIPELINE,
  AgentOperatorMode.PIPELINE,
)

const definitions: Record<Operator, Config> = {
  [Operator.Begin]: agentCore('Begin', {
    descriptionKey: 'flow.beginDescription',
    consumesBeginInputs: true,
    supportsGlobalVariables: true,
    isRootNode: true,
  }),
  [Operator.Retrieval]: agentCore('Retrieval', {
    consumesBeginInputs: true,
    supportsGlobalVariables: true,
  }),
  [Operator.Message]: sharedCore('Message', { consumesBeginInputs: true }),
  [Operator.A2UI]: sharedCore('A2UI Card', { consumesBeginInputs: true }),
  [Operator.Categorize]: agentControl('Categorize', {
    descriptionKey: 'flow.categorizeDescription',
    consumesBeginInputs: true,
  }),
  [Operator.Switch]: sharedControl('Switch'),
  [Operator.Relevant]: agentControl('Relevant'),
  [Operator.RewriteQuestion]: agentControl('Rewrite Question', {
    consumesBeginInputs: true,
  }),
  [Operator.KeywordExtract]: agentControl('Keyword Extract', {
    consumesBeginInputs: true,
  }),
  [Operator.Agent]: agentNode('Agent', {
    descriptionKey: 'flow.agentDescription',
    allowSingleStepDebug: true,
    consumesBeginInputs: true,
    supportsStructuredOutput: true,
    supportsGlobalVariables: true,
  }),
  [Operator.Tool]: agentNode('Tool', { excludeFromComponents: true }),
  [Operator.WaitingDialogue]: agentNode('Waiting Dialogue', {
    consumesBeginInputs: true,
  }),
  [Operator.Note]: sharedUtility('Note', { excludeFromComponents: true }),
  [Operator.Placeholder]: sharedUtility('Placeholder', {
    excludeFromComponents: true,
    excludeFromGraph: true,
  }),
  [Operator.Iteration]: sharedControl('Iteration'),
  [Operator.IterationStart]: sharedControl('Iteration Item'),
  [Operator.Code]: agentNode('Code Exec', { allowSingleStepDebug: true }),
  [Operator.DuckDuckGo]: agentTool('DuckDuckGo', {
    descriptionKey: 'flow.duckDuckGoDescription',
    consumesBeginInputs: true,
  }),
  [Operator.Wikipedia]: agentTool('Wikipedia', { consumesBeginInputs: true }),
  [Operator.DeepL]: agentTool('DeepL', {
    descriptionKey: 'flow.deepLDescription',
    consumesBeginInputs: true,
  }),
  [Operator.BGPT]: agentTool('BGPT', {
    descriptionKey: 'flow.bGPTDescription',
    allowSingleStepDebug: true,
    consumesBeginInputs: true,
  }),
  [Operator.PubMed]: agentTool('PubMed', { consumesBeginInputs: true }),
  [Operator.ArXiv]: agentTool('ArXiv', {
    descriptionKey: 'flow.arXivDescription',
    consumesBeginInputs: true,
  }),
  [Operator.Google]: agentTool('Google', {
    descriptionKey: 'flow.googleDescription',
    consumesBeginInputs: true,
  }),
  [Operator.Bing]: agentTool('Bing', { consumesBeginInputs: true }),
  [Operator.GoogleScholar]: agentTool('Google Scholar', {
    descriptionKey: 'flow.googleScholarDescription',
    consumesBeginInputs: true,
  }),
  [Operator.GitHub]: agentTool('GitHub', {
    descriptionKey: 'flow.gitHubDescription',
    consumesBeginInputs: true,
  }),
  [Operator.SearXNG]: agentTool('SearXNG', {
    descriptionKey: 'flow.searXNGDescription',
    consumesBeginInputs: true,
  }),
  [Operator.KeenableSearch]: agentTool('Keenable', {
    descriptionKey: 'flow.keenableSearchDescription',
    consumesBeginInputs: true,
  }),
  [Operator.QueritSearch]: agentTool('Querit Search', {
    descriptionKey: 'flow.queritSearchDescription',
    consumesBeginInputs: true,
  }),
  [Operator.TavilySearch]: agentTool('Tavily Search', {
    descriptionKey: 'flow.tavilySearchDescription',
    consumesBeginInputs: true,
  }),
  [Operator.TavilyExtract]: agentTool('Tavily Extract', {
    descriptionKey: 'flow.tavilyExtractDescription',
  }),
  [Operator.ImageGeneration]: agentTool('Image Generation', {
    descriptionKey: 'flow.imageGenerationDescription',
    consumesBeginInputs: true,
  }),
  [Operator.AkShare]: agentTool('AkShare', {
    descriptionKey: 'flow.akShareDescription',
  }),
  [Operator.QWeather]: agentTool('QWeather', {
    consumesBeginInputs: true,
    descriptionKey: 'flow.qWeatherDescription',
  }),
  [Operator.WenCai]: agentTool('WenCai', { consumesBeginInputs: true }),
  [Operator.YahooFinance]: agentTool('Yahoo Finance', {
    allowSingleStepDebug: true,
  }),
  [Operator.ExeSQL]: sharedData('Execute SQL', { allowSingleStepDebug: true }),
  [Operator.Crawler]: sharedData('Crawler', {
    descriptionKey: 'flow.crawlerDescription',
  }),
  [Operator.Invoke]: sharedData('HTTP Request', {
    descriptionKey: 'flow.invokeDescription',
  }),
  [Operator.Email]: sharedData('Email'),
  [Operator.UserFillUp]: agentData('User Fill Up', {
    consumesBeginInputs: true,
  }),
  [Operator.StringTransform]: sharedData('String Transform'),
  [Operator.Browser]: agentTool('Browser', {
    descriptionKey: 'flow.browserDescription',
    allowSingleStepDebug: true,
    consumesBeginInputs: true,
    supportsGlobalVariables: true,
  }),
  [Operator.PipelineChunker]: agentData('File chunks', {
    nameKey: 'agent.fileChunks.label',
    descriptionKey: 'agent.fileChunks.description',
    allowSingleStepDebug: true,
    consumesBeginInputs: true,
    supportsGlobalVariables: true,
  }),
  [Operator.DocGenerator]: sharedData('Doc Generator'),
  [Operator.HTMLReport]: sharedContent('HTML Report'),
  [Operator.ExcelProcessor]: pipelineData('Excel Processor'),
  [Operator.DataOperations]: sharedData('Data Operations'),
  [Operator.ListOperations]: sharedData('List Operations'),
  [Operator.VariableAssigner]: sharedData('Variable Assigner', {
    descriptionKey: 'flow.variableAssignerDescription',
    supportsGlobalVariables: true,
  }),
  [Operator.VariableAggregator]: sharedData('Variable Aggregator', {
    supportsGlobalVariables: true,
  }),
  [Operator.Loop]: sharedControl('Loop', {
    descriptionKey: 'flow.loopDescription',
  }),
  [Operator.LoopStart]: sharedControl('Loop Item'),
  [Operator.ExitLoop]: sharedControl('Exit Loop'),
  [Operator.File]: pipelineNode('File', { isRootNode: true }),
  [Operator.Parser]: pipelineNode('Parser', {
    descriptionKey: 'flow.parserDescription',
  }),
  [Operator.Tokenizer]: pipelineNode('Tokenizer', {
    descriptionKey: 'flow.tokenizerDescription',
  }),
  [Operator.TokenChunker]: pipelineNode('Token Chunker', {
    descriptionKey: 'flow.tokenChunkerDescription',
  }),
  [Operator.TitleChunker]: pipelineNode('Title Chunker', {
    descriptionKey: 'flow.titleChunkerDescription',
  }),
  [Operator.OneChunker]: pipelineNode('Whole document', {
    descriptionKey: 'flow.oneChunkerDescription',
  }),
  [Operator.TableChunker]: pipelineNode('Table rows', {
    descriptionKey: 'flow.tableChunkerDescription',
  }),
  [Operator.PresentationChunker]: pipelineNode('Slides', {
    descriptionKey: 'flow.presentationChunkerDescription',
  }),
  [Operator.QAChunker]: pipelineNode('Question and answer pairs', {
    descriptionKey: 'flow.qAChunkerDescription',
  }),
  [Operator.TagChunker]: pipelineNode('Tags', {
    descriptionKey: 'flow.tagChunkerDescription',
  }),

  [Operator.Compiler]: pipelineNode('Compiler', {
    descriptionKey: 'flow.compilerDescription',
  }),
  [Operator.Extractor]: pipelineNode('Extractor', {
    allowSingleStepDebug: true,
  }),
}

// Keep the palette order and derive each node's type, icon and description
// from its key, so a copied entry cannot point at the wrong debug form.
export const agentOperatorRegistry = Object.fromEntries(
  (Object.keys(definitions) as Operator[]).map((type) => {
    const config = definitions[type]
    return [
      type,
      {
        ...config,
        type,
        nodeType: NodeMap[type] || 'ragNode',
        description: resolveOperatorDescription(type, config.defaultName),
        iconKey: type,
      } satisfies AgentOperatorDefinition,
    ]
  }),
) as OperatorRegistry

export function getOperatorDefinition(type?: string | null) {
  if (!type) {
    return undefined
  }

  return agentOperatorRegistry[type as Operator]
}

export function isDslOperator(type?: string | null): boolean {
  return !getOperatorDefinition(type)?.excludeFromComponents
}

export function isPersistedGraphOperator(type?: string | null): boolean {
  return !getOperatorDefinition(type)?.excludeFromGraph
}
