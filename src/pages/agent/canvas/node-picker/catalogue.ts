import { Operator, RestrictedUpstreamMap } from '../../constant'
import { fixedChunkers } from '../../constant/fixed-chunkers'

export interface OperatorGroup {
  id: string
  /** Absent for the pipeline's plain steps. */
  headingKey?: string
  operators: Operator[]
}

const AGENT_GROUPS: OperatorGroup[] = [
  {
    id: 'foundation',
    headingKey: 'flow.foundation',
    operators: [Operator.Agent, Operator.Retrieval],
  },
  {
    id: 'dialog',
    headingKey: 'flow.dialog',
    operators: [Operator.Message, Operator.A2UI, Operator.UserFillUp],
  },
  {
    id: 'flow',
    headingKey: 'flow.flow',
    operators: [
      Operator.Switch,
      Operator.Iteration,
      Operator.Loop,
      Operator.ExitLoop,
      Operator.Categorize,
    ],
  },
  {
    id: 'data',
    headingKey: 'flow.dataManipulation',
    operators: [
      Operator.Code,
      Operator.StringTransform,
      Operator.DataOperations,
      Operator.VariableAssigner,
      Operator.ListOperations,
      Operator.VariableAggregator,
    ],
  },
  {
    id: 'tools',
    headingKey: 'flow.tools',
    operators: [
      Operator.KeenableSearch,
      Operator.QueritSearch,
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
    ],
  },
]

const CHUNKERS: Operator[] = [
  Operator.TokenChunker,
  Operator.TitleChunker,
  ...fixedChunkers,
]

/** A pipeline has at most one of each of these. */
const SINGLE = new Set<Operator>([
  Operator.Parser,
  Operator.Tokenizer,
  ...CHUNKERS,
])

const keep = (
  groups: OperatorGroup[],
  allowed: (operator: Operator) => boolean,
) =>
  groups.flatMap((group) => {
    const operators = group.operators.filter(allowed)
    return operators.length ? [{ ...group, operators }] : []
  })

/** `container` is the kind of loop the new node will sit in, if any. */
export const agentGroups = (container?: string) =>
  keep(
    AGENT_GROUPS,
    (operator) => operator !== Operator.ExitLoop || container === Operator.Loop,
  )

export function pipelineGroups({
  components,
  source,
  present,
}: {
  /** Component names as the backend publishes them: Go sends lowercase
   * registry keys, Python the DSL names. */
  components: string[]
  /** What the new node will follow. */
  source?: string
  /** Operators already on the canvas. */
  present: ReadonlySet<string>
}) {
  // The catalogue can contain components without an editor, or File, the
  // fixed entry point. It restricts adding nodes, never reading a saved one.
  const supported = new Set(components.map((name) => name.toLowerCase()))
  const afterChunks =
    source === Operator.Extractor || source === Operator.Compiler
  return keep(
    [
      {
        id: 'steps',
        operators: [
          Operator.Parser,
          Operator.Tokenizer,
          Operator.Compiler,
          Operator.Extractor,
        ],
      },
      {
        id: 'chunkers',
        headingKey: 'flow.chunker',
        operators: afterChunks ? [] : CHUNKERS,
      },
    ],
    (operator) =>
      supported.has(operator.toLowerCase()) &&
      !(source && RestrictedUpstreamMap[source]?.includes(operator)) &&
      !(SINGLE.has(operator) && present.has(operator)),
  )
}
