import { Operator, RestrictedUpstreamMap } from '../constant'
import { fixedChunkers } from '../constant/fixed-chunkers'
import { isIterationContainerLabel } from '../iteration-layout'

/** Nodes that end a path: the canvas gives them no way out. */
const LAST = new Set<string>([
  Operator.Message,
  Operator.A2UI,
  Operator.ExitLoop,
  Operator.Tokenizer,
])
const CHUNKERS = new Set<string>([
  Operator.TokenChunker,
  Operator.TitleChunker,
  ...fixedChunkers,
])

function canFollow(source: string, target: string) {
  if (
    CHUNKERS.has(target) &&
    (source === Operator.Extractor || source === Operator.Compiler)
  )
    return false
  // A source without an entry connects to nothing, as on the canvas.
  return (
    RestrictedUpstreamMap[source]?.every((item) => item !== target) ?? false
  )
}

export type InsertProblem = 'nested' | 'last' | 'afterSource' | 'beforeTarget'

/** Why `operator` cannot be added at a place. `source` and `target` are the
 * operators it would come to stand between. */
export function insertProblem(
  operator: string,
  {
    inContainer,
    source,
    target,
  }: { inContainer?: boolean; source?: string; target?: string },
): InsertProblem | undefined {
  if (inContainer && isIterationContainerLabel(operator)) return 'nested'
  if (target && LAST.has(operator)) return 'last'
  if (source && !canFollow(source, operator)) return 'afterSource'
  if (target && !canFollow(operator, target)) return 'beforeTarget'
  return undefined
}
