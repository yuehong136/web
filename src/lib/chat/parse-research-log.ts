/**
 * Progress lines arrive inside the retrieval envelope. New turns describe
 * stages and target counts. Saved conversations can also contain the older
 * per-query log. Counts of targets are not counts of completed lookups.
 */
export type ResearchStep =
  | { kind: 'search'; query: string }
  | { kind: 'found'; count: number; milliseconds: number }
  | { kind: 'sources' }
  | { kind: 'activity'; operation: keyof typeof ACTIVITY }
  | { kind: 'plan' }
  | { kind: 'targets'; count: number; round: number }
  | { kind: 'limit' }
  | { kind: 'check' }
  | { kind: 'enough'; question: string }
  | { kind: 'questions'; questions: string[] }
  /** Lines this list does not know, shown as they came. */
  | { kind: 'text'; text: string }

export interface ResearchLog {
  steps: ResearchStep[]
  searches: number
  /** Passages all searches returned, together. */
  passages: number
  /** What was looked up last. */
  latestQuery?: string
}

// Match whole, server-owned progress lines. Neither a tool name returned by
// a model nor a planned target is evidence that a passage was retrieved.
const ACTIVITY = {
  route: '[Formalizing the question] Choosing a search strategy.',
  preliminary: '[Preliminary search] Looking for initial evidence.',
  direct: '[Direct search] Looking for matching passages.',
  reuse: '[Agentic research] Reusing earlier results.',
  knowledge: '[Hybrid search] Searching the knowledge base.',
  keyword: '[BM25 search] Searching by keyword.',
  semantic: '[Vector search] Searching by meaning.',
  table: '[Structured search] Checking table data.',
  web: '[Web search] Searching the web.',
  dataset: '[Dataset navigation] Locating relevant documents.',
  catalog: '[Catalog navigation] Reading the document outline.',
  mindMap: '[Mindmap navigation] Following the mind map.',
  graph: '[Graph exploration] Following knowledge graph links.',
  wiki: '[Wiki lookup] Checking the compiled wiki.',
  nearby: '[Source inspection] Checking nearby passages.',
  compare: '[Source inspection] Comparing passages.',
  find: '[Source inspection] Finding terms in passages.',
  ready: '[Composing the answer] Preparing an answer from the sources.',
  partial: '[Composing the answer] Some questions remain unresolved.',
  empty: '[Composing the answer] No matching passages found.',
} as const
const activities = new Map<string, keyof typeof ACTIVITY>(
  (Object.keys(ACTIVITY) as (keyof typeof ACTIVITY)[]).map((key) => [
    ACTIVITY[key],
    key,
  ]),
)

const SEARCH = /^Searching by `(.+)`\.\.\.$/
const FOUND = /^Retrieval (\d+) results in ([\d.]+)ms$/
const CHECK = 'Checking the sufficiency for retrieved information.'
const ENOUGH = /^Yes, the retrieved information is sufficient for '(.+)'\.$/
const QUESTIONS = 'Next step is to search for the following questions:'
const QUESTION = /^- (.+)$/
const TARGETS =
  /^(?:\[Orchestrator\] )?Checking ([1-9]\d?) search targets? \(round ([1-9]\d?)\)\.$/

function readLine(line: string): ResearchStep {
  const operation = activities.get(line)
  if (operation) return { kind: 'activity', operation }
  // Saved messages may predate the stage labels.
  if (
    line === '[Agentic RAG] Searching sources.' ||
    line === 'Searching sources.'
  )
    return { kind: 'sources' }
  if (
    line === '[Planner] Planning follow-up searches.' ||
    line === 'Planning follow-up searches.'
  )
    return { kind: 'plan' }
  if (
    line ===
      '[Agentic research] Research time limit reached. Using available sources.' ||
    line === 'Research time limit reached. Using available sources.'
  )
    return { kind: 'limit' }
  const targets = TARGETS.exec(line)
  if (targets)
    return {
      kind: 'targets',
      count: Number(targets[1]),
      round: Number(targets[2]),
    }
  const search = SEARCH.exec(line)
  if (search) return { kind: 'search', query: search[1].trim() }
  const found = FOUND.exec(line)
  if (found)
    return {
      kind: 'found',
      count: Number(found[1]),
      milliseconds: Number(found[2]),
    }
  if (
    line === CHECK ||
    line === '[Agentic research] Checking sources and coverage.' ||
    line === 'Checking sources and coverage.'
  )
    return { kind: 'check' }
  const enough = ENOUGH.exec(line)
  if (enough) return { kind: 'enough', question: enough[1].trim() }
  if (line === QUESTIONS) return { kind: 'questions', questions: [] }
  return { kind: 'text', text: line }
}

/** `content`: the log with a line break after every message. */
export function parseResearchLog(content: string): ResearchLog {
  const log: ResearchLog = { steps: [], searches: 0, passages: 0 }
  for (const raw of content.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const last = log.steps.at(-1)
    const question = last?.kind === 'questions' && QUESTION.exec(line)
    if (question) {
      last.questions.push(question[1].trim())
      continue
    }
    const step = readLine(line)
    if (step.kind === 'text' && last?.kind === 'text') {
      last.text += `\n${raw.trimEnd()}`
      continue
    }
    log.steps.push(step)
    if (step.kind === 'search') {
      log.searches += 1
      log.latestQuery = step.query
    } else if (step.kind === 'found') log.passages += step.count
  }
  return log
}
