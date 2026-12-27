import { v4 as uuid } from 'uuid'
import { createStore } from 'zustand/vanilla'
import {
  conversationAPI,
  type ComparisonRequest,
  type CompletionMessage,
} from '@/api/conversation'
import type { UploadedFileInfo } from '@/config/chat'
import {
  findLLMModel,
  getLLMModelLabel,
  getLLMModelValue,
  isLLMModelEnabled,
  type MyLLMProvider,
} from '@/stores/model'
import { isRunTerminal, type RunPhase } from '@/lib/streaming'
import {
  consumeExploreResponse,
  type ExploreStreamState,
} from '@/pages/explore/hooks/explore-stream'

export interface ComparisonModel {
  reference: string
  provider: string
  label: string
}

export type ColumnOptions = Pick<ComparisonRequest, 'thinking' | 'temperature'>
export interface ComparisonColumn extends ColumnOptions {
  model: ComparisonModel
  /** A replacement model starts its own history, even when switching back. */
  branch: string
}

export interface ComparisonOutput {
  id: string
  content: string
  thinking: string
  references: ExploreStreamState['references']
}

export interface ComparisonAnswer {
  column: ComparisonColumn
  phase: RunPhase
  output: ComparisonOutput
  /** The last successful answer survives a failed or cancelled regeneration. */
  saved?: ComparisonOutput
}

interface Question extends CompletionMessage {
  id: string
  role: 'user'
}
interface Turn {
  question: Question
  answers: Record<number, ComparisonAnswer | undefined>
}

interface ComparisonState {
  columns: ComparisonColumn[]
  turns: Turn[]
  focus?: number
}

export type SharedQuestion = {
  text: string
  files: UploadedFileInfo[]
} & Pick<ComparisonRequest, 'reasoning' | 'internet'>

export function comparisonModels(providers: MyLLMProvider, initial?: string) {
  const catalog = new Map<string, ComparisonModel>()
  for (const [provider, group] of Object.entries(providers)) {
    for (const model of group.llm) {
      if (
        !['chat', 'image2text'].includes(model.type) ||
        !isLLMModelEnabled(model)
      )
        continue
      const reference = getLLMModelValue(model, provider)
      if (findLLMModel(providers, reference, true))
        catalog.set(reference, {
          reference,
          provider,
          label: getLLMModelLabel(model),
        })
    }
  }
  const match = findLLMModel(providers, initial, true)
  const current =
    match && catalog.get(getLLMModelValue(match.model, match.provider))
  const models = Array.from(catalog.values())
  return current
    ? [current, ...models.filter((model) => model !== current)]
    : models
}

function newColumn(model: ComparisonModel): ComparisonColumn {
  return { model, branch: uuid() }
}

function history(turns: Turn[], index: number, branch: string) {
  const messages: CompletionMessage[] = []
  for (const { question, answers } of turns) {
    const answer = answers[index]
    if (answer?.column.branch !== branch || !answer.saved) continue
    messages.push(question, {
      id: question.id,
      role: 'assistant',
      content: answer.saved.content,
    })
  }
  return messages
}

type Snapshot = {
  turn: number
  column: ComparisonColumn
  request: ComparisonRequest
}
type Run = Snapshot & { controller: AbortController; id: string }

/** One in-memory store per mounted comparison. No global drafts or query-cache writes. */
export function createComparison(models: ComparisonModel[]) {
  const store = createStore<ComparisonState>(() => ({
    columns: models.length >= 2 ? models.slice(0, 2).map(newColumn) : [],
    turns: [],
  }))
  const runs = new Map<number, Run>()
  // Keep just the latest immutable request per column. Draft edits affect the next question.
  const requests = new Map<number, Snapshot>()

  const update = (index: number, run: Run, answer: ComparisonAnswer) => {
    if (runs.get(index) !== run) return
    if (isRunTerminal(answer.phase)) runs.delete(index)
    store.setState((state) => {
      const turns = state.turns.slice()
      const turn = turns[run.turn]
      turns[run.turn] = {
        ...turn,
        answers: { ...turn.answers, [index]: answer },
      }
      return { turns }
    })
  }

  const finish = (index: number, run: Run, phase: RunPhase) => {
    if (runs.get(index) !== run) return
    const previous = store.getState().turns[run.turn].answers[index]
    if (previous)
      update(index, run, {
        ...previous,
        phase,
        output: previous.saved ?? previous.output,
      })
  }

  const generate = async (index: number, snapshot: Snapshot) => {
    const { column, turn, request } = snapshot
    const run = { ...snapshot, controller: new AbortController(), id: uuid() }
    const { signal } = run.controller
    const saved = store.getState().turns[turn].answers[index]?.saved
    runs.set(index, run)
    requests.set(index, snapshot)
    update(index, run, {
      column,
      saved,
      phase: 'running',
      output: { id: run.id, content: '', thinking: '', references: [] },
    })
    try {
      const response = await conversationAPI.comparison(request, { signal })
      if (signal.aborted) {
        await response.body?.cancel()
        return
      }
      await consumeExploreResponse(
        response,
        signal,
        ({ answer, references, phase }) => {
          if (runs.get(index) !== run) return
          const output = {
            id: run.id,
            content: answer.content,
            thinking: answer.thinking,
            references,
          }
          if (phase === 'completed' && !output.content.trim()) {
            finish(index, run, 'failed')
            return
          }
          if (isRunTerminal(phase) && phase !== 'completed') {
            finish(index, run, phase)
            return
          }
          update(index, run, {
            column,
            phase,
            output,
            saved: phase === 'completed' ? output : saved,
          })
        },
      )
    } catch {
      finish(index, run, signal.aborted ? 'locallyStopped' : 'failed')
    }
  }

  const stop = (index: number) => {
    const run = runs.get(index)
    if (!run) return
    finish(index, run, 'locallyStopped')
    run.controller.abort()
  }

  const stopAll = () => {
    for (const index of runs.keys()) stop(index)
  }

  const send = (
    draft: SharedQuestion,
    common: Pick<ComparisonRequest, 'chat_id' | 'quote' | 'metadata_condition'>,
  ) => {
    const { turns, columns, focus } = store.getState()
    if (runs.size || !columns.length || !draft.text.trim()) return false
    const question: Question = { id: uuid(), role: 'user', content: draft.text }
    // Local data-URL previews can be much larger than the authorized descriptor.
    if (draft.files.length)
      question.files = draft.files.map((file) => ({
        ...file,
        preview_url: null,
      }))
    store.setState({ turns: [...turns, { question, answers: {} }] })
    columns.forEach((column, index) => {
      if (focus !== undefined && focus !== index) return
      const request: ComparisonRequest = {
        ...structuredClone(common),
        llm_id: column.model.reference,
        temperature: column.temperature,
        thinking: column.thinking,
        reasoning: draft.reasoning,
        internet: draft.internet,
        messages: [...history(turns, index, column.branch), question],
      }
      void generate(index, { column, request, turn: turns.length })
    })
    return true
  }

  return {
    store,
    // An unavailable catalogue can recover while the comparison stays open.
    // Only seed an empty workspace. Never replace a user's chosen branches.
    initialize(available: ComparisonModel[]) {
      if (available.length >= 2 && !store.getState().columns.length)
        store.setState({ columns: available.slice(0, 2).map(newColumn) })
    },
    send,
    stop,
    stopAll,
    cancel() {
      const pending = Array.from(runs.values())
      requests.clear()
      runs.clear()
      for (const run of pending) run.controller.abort()
    },
    latest(index: number, turn: number) {
      return requests.get(index)?.turn === turn
    },
    replay(index: number, turn: number) {
      const snapshot = requests.get(index)
      if (!snapshot || snapshot.turn !== turn || runs.has(index)) return
      void generate(index, snapshot)
    },
    setFocus(index?: number) {
      const { columns, turns } = store.getState()
      if (
        index !== undefined &&
        (!columns[index] ||
          !turns.some(
            (turn) =>
              turn.answers[index]?.saved &&
              turn.answers[index]?.column.branch === columns[index].branch,
          ))
      )
        return
      store.setState({ focus: index })
    },
    configure(index: number, options: ColumnOptions) {
      const columns = store.getState().columns.slice()
      columns[index] = { ...columns[index], ...options }
      store.setState({ columns })
    },
    choose(index: number, model: ComparisonModel) {
      const { columns, focus } = store.getState()
      if (
        runs.size ||
        index > columns.length ||
        index >= 3 ||
        columns.some((col) => col.model.reference === model.reference)
      )
        return
      requests.delete(index)
      const next = columns.slice()
      next[index] = newColumn(model)
      store.setState({
        columns: next,
        focus: index === focus ? undefined : focus,
      })
    },
    remove(index: number) {
      const { columns, turns, focus } = store.getState()
      if (runs.size || columns.length < 2 || !columns[index]) return false
      const remaining = columns.filter((_, n) => n !== index)
      const snapshots = new Map(requests)
      requests.clear()
      const retained: Turn[] = []
      turns.forEach(({ question, answers }, turn) => {
        // Column positions and question positions can both move. Carry each
        // surviving snapshot with its answer and leave its request unchanged.
        const next: Turn['answers'] = {}
        remaining.forEach((_, slot) => {
          const old = slot < index ? slot : slot + 1
          const answer = answers[old]
          if (!answer) return
          next[slot] = answer
          const snapshot = snapshots.get(old)
          if (snapshot?.turn === turn)
            requests.set(slot, { ...snapshot, turn: retained.length })
        })
        if (Object.keys(next).length) retained.push({ question, answers: next })
      })
      store.setState({
        columns: remaining,
        turns: retained,
        focus:
          remaining.length < 2 || focus === undefined || focus === index
            ? undefined
            : focus > index
              ? focus - 1
              : focus,
      })
      return true
    },
  }
}
