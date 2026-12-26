/**
 * Deep research reports its progress as sentences, one per line, always in
 * English (`tree_structured_query_decomposition_retrieval.py` in MultiRAG).
 * They are read here as steps. The service searches several questions at the
 * same time and does not say which one a result belongs to, so the steps stay
 * a flat list in the order they arrived.
 */
export type ResearchStep =
  | { kind: 'search'; query: string }
  | { kind: 'found'; count: number; milliseconds: number }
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

const SEARCH = /^Searching by `(.+)`\.\.\.$/
const FOUND = /^Retrieval (\d+) results in ([\d.]+)ms$/
const CHECK = 'Checking the sufficiency for retrieved information.'
const ENOUGH = /^Yes, the retrieved information is sufficient for '(.+)'\.$/
const QUESTIONS = 'Next step is to search for the following questions:'
const QUESTION = /^- (.+)$/

function readLine(line: string): ResearchStep {
  const search = SEARCH.exec(line)
  if (search) return { kind: 'search', query: search[1].trim() }
  const found = FOUND.exec(line)
  if (found)
    return {
      kind: 'found',
      count: Number(found[1]),
      milliseconds: Number(found[2]),
    }
  if (line === CHECK) return { kind: 'check' }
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
