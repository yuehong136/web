import type { QueryClient } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import isEqual from 'lodash/isEqual'
import { APIError } from '@/api/client-types'
import { validSaveTime } from '@/api/agent-save'
import { agentAPI } from '@/api/agent'
import { replaceAgentDsl } from '@/api/agent-restore'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import { agentSaved } from '@/hooks/use-agent-mutation'
import { resolveLocalizedText } from '@/lib/agent'
import { toast } from '@/lib/toast'
import type { AgentDsl, AgentFlow } from '@/types/agent'
import { adaptAgentFlow, parseDslPayload } from '../adapters/flow'
import { useCanvasState } from '../canvas/canvas-state'
import {
  draftTitle,
  inTurn,
  isDraftDirty,
  pendingSaves,
  savedGraph,
  trackDraft,
  useAgentDraft,
} from '../draft'
import { withoutHistory } from '../history/graph-history'
import { openGraph } from '../hooks/use-fetch-data'
import { buildDefaultDslGlobals, normalizeLegacyChunkerDsl } from '../operators'
import { widgetSettingsGlobalKey } from '../share/widget-settings'
import useGraphStore from '../store'

/** One canvas taking the place of another. Kept while it is tried again. */
export interface Replacement {
  client: QueryClient
  canvasId: string
  /** Saves what is on the canvas; resolves to nothing when that failed. */
  save: (title: string) => Promise<unknown>
  /** As the server stored it, keys included. It is sent back untouched, but
   * for the options of the Share dialog. */
  dsl: AgentDsl
  /** What the server had until then: the way back. */
  before?: AgentDsl
}

/** Which part did not work: keeping the current canvas, replacing it, or
 * hearing whether it was replaced. */
export type FailedStep = 'keep' | 'replace' | 'answer'

export class RestoreError extends Error {
  readonly step: FailedStep
  constructor(step: FailedStep) {
    super(`Restore failed: ${step}`)
    this.step = step
  }
}

const isOpen = (id: string) => savedGraph.current?.id === id
const hasEdits = (id: string) => isOpen(id) && isDraftDirty()

/** Under the name of now: an undo can come when the agent has another one. */
const keepCurrent = ({ client, canvasId, save }: Replacement) =>
  save(
    draftTitle() ||
      resolveLocalizedText(
        client.getQueryData<AgentFlow>(agentQueryKeys.detail(canvasId))?.title,
      ),
  )

/** The server renames what older versions of the product called differently. */
const asStored = (dsl: AgentDsl) =>
  normalizeLegacyChunkerDsl(parseDslPayload(dsl))

/** The options of the Share dialog are stored in the canvas, but they belong to
 * the agent: a version comes back with those of now. */
function withOptionsOf(now: AgentDsl, dsl: AgentDsl): AgentDsl {
  const options = parseDslPayload(now)?.globals?.[widgetSettingsGlobalKey]
  const version = parseDslPayload(dsl)
  if (!version || isEqual(version.globals?.[widgetSettingsGlobalKey], options))
    return dsl
  // A canvas does not run with globals that lack the usual ones.
  const { [widgetSettingsGlobalKey]: _, ...globals } =
    version.globals ?? buildDefaultDslGlobals()
  return {
    ...version,
    globals: options
      ? { ...globals, [widgetSettingsGlobalKey]: options }
      : globals,
  }
}

/** The answer can get lost after the server did what it was asked to. */
async function send({ canvasId, dsl }: Replacement) {
  try {
    return (await replaceAgentDsl(canvasId, dsl)).update_time
  } catch (error) {
    if (!(error instanceof APIError && error.status === 0))
      throw new RestoreError('replace')
    const now = await agentAPI.fetchAgent(canvasId).catch(() => {
      throw new RestoreError('answer')
    })
    if (!validSaveTime(now.update_time)) throw new RestoreError('answer')
    if (!isEqual(asStored(now.dsl), asStored(dsl)))
      throw new RestoreError('replace')
    return now.update_time
  }
}

/** Resolves to false when something was edited meanwhile, which has to be
 * kept before it is replaced. */
async function replace(replacement: Replacement) {
  const { client, canvasId: id } = replacement
  const detail = agentQueryKeys.detail(id)
  const settle = () => {
    if (!isOpen(id)) return
    useAgentDraft.setState({ phase: 'saved' })
    trackDraft()
  }
  if (hasEdits(id)) return false
  if (isOpen(id)) useAgentDraft.setState({ phase: 'saving' })
  let savedAt: number
  try {
    replacement.before ??= await agentAPI.fetchAgent(id).then(
      (flow) => flow.dsl,
      () => {
        throw new RestoreError('replace')
      },
    )
    replacement.dsl = withOptionsOf(replacement.before, replacement.dsl)
    savedAt = await send(replacement)
  } catch (error) {
    settle()
    // Another tab can save before the next try. Without an answer the canvas
    // may be replaced already, so what was there before still counts.
    if ((error as RestoreError).step === 'replace')
      replacement.before = undefined
    // Whatever the server has now, the editor goes on from that.
    void client.invalidateQueries({ queryKey: detail })
    throw error
  }
  if (hasEdits(id)) {
    settle()
    return false
  }

  const flow = adaptAgentFlow({
    ...client.getQueryData<AgentFlow>(detail),
    id,
    dsl: replacement.dsl,
    update_time: savedAt,
  })
  agentSaved(client, id, { dsl: flow.dsl }, savedAt)
  if (isOpen(id)) {
    // Nothing of the old canvas carries over, not even what was selected.
    withoutHistory(() =>
      useGraphStore.setState(useGraphStore.getInitialState()),
    )
    openGraph(flow, true)
    useAgentDraft.setState(({ replaced = 0 }) => ({
      phase: 'saved',
      savedAt,
      replaced: replaced + 1,
    }))
  }
  return true
}

/**
 * Saves what is on the canvas, unsaved edits included, and then puts another
 * stored canvas in its place. Rejects with a `RestoreError`; the canvas is then
 * as it was, and the same replacement can be tried again.
 */
export async function replaceCanvas(replacement: Replacement) {
  const { canvasId } = replacement
  for (;;) {
    await pendingSaves()
    if (hasEdits(canvasId)) {
      if (!(await keepCurrent(replacement))) throw new RestoreError('keep')
      replacement.before = undefined
    }
    if (await inTurn(() => replace(replacement))) return
  }
}

/** Long enough to look at the canvas and decide. */
const UNDO_OFFER_MS = 15_000

let withdrawOffer = () => {}

/** Says that the canvas was replaced and offers the way back, for as long as
 * this canvas is open and nothing else took its place. */
export function offerUndo(
  { before, ...replaced }: Replacement,
  {
    title,
    t,
    onSettled,
  }: {
    title: string
    t: TFunction
    onSettled?: (saved: boolean) => void
  },
) {
  withdrawOffer()
  if (!before || isEqual(before, replaced.dsl)) {
    toast.success(title)
    return
  }
  const back: Replacement = { ...replaced, dsl: before }
  let busy = false
  const undo = async () => {
    if (busy) return
    busy = true
    try {
      await replaceCanvas(back)
      toast.success(t('agent.delivery.checkpoint.restoreUndone'))
      onSettled?.(true)
    } catch {
      toast.error(t('agent.delivery.checkpoint.restoreUndoFailed'), {
        action: { label: t('common.retry'), onClick: () => void undo() },
      })
      onSettled?.(false)
    } finally {
      busy = false
    }
  }

  const id = toast.success(title, {
    description: t('agent.delivery.checkpoint.restoreKept'),
    duration: UNDO_OFFER_MS,
    action: {
      label: t('agent.canvas.controls.undo'),
      onClick: () => void undo(),
    },
  })
  const count = useAgentDraft.getState().replaced
  const stopDraft = useAgentDraft.subscribe((state) => {
    if (state.replaced !== count) withdrawOffer()
  })
  // Locked, or running what was restored: the history still has the way back.
  const stopCanvas = useCanvasState.subscribe(({ held }) => {
    if (held) withdrawOffer()
  })
  withdrawOffer = () => {
    stopDraft()
    stopCanvas()
    toast.dismiss(id)
    withdrawOffer = () => {}
  }
}
